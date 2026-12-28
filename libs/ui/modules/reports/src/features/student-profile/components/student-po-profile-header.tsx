'use client';

import { memo, useId } from 'react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  FieldLabel,
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';
import {
  formatPublishedTimestamp,
  formatSnapshotLabel,
  freshnessLabel,
  shortHash,
} from '../format';
import type { StudentPublication } from '../types';

export const StudentPOProfileHeader = memo(function StudentPOProfileHeader({
  publication,
  publications,
  measuredCount,
  totalCount,
  headingId,
  onSelectPublication,
}: {
  publication: StudentPublication;
  publications: readonly StudentPublication[];
  measuredCount: number | null;
  totalCount: number;
  headingId: string;
  onSelectPublication: (publicationId: string) => void;
}) {
  const selectId = useId();

  return (
    <CardHeader className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <CardTitle className="sr-only">
            <h2 id={headingId}>Program Outcome profile (PO1–PO11)</h2>
          </CardTitle>
          <CardDescription>
            Official results, frozen at the moment your program published them.
          </CardDescription>
        </div>
        <Badge variant={publication.stale ? 'secondary' : 'default'}>
          {freshnessLabel(publication)}
        </Badge>
      </div>

      <Field>
        <FieldLabel htmlFor={selectId}>Snapshot / term</FieldLabel>
        <NativeSelect
          id={selectId}
          value={publication.id}
          onChange={(event) => onSelectPublication(event.target.value)}
        >
          {publications.map((item) => (
            <NativeSelectOption key={item.id} value={item.id}>
              {formatSnapshotLabel(item)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>

      {publication.stale && (
        <Alert role="status">
          <AlertTitle>Republication pending</AlertTitle>
          <AlertDescription>
            Grades or course mappings changed after this was published. These
            scores stay as they are until your program publishes again.
          </AlertDescription>
        </Alert>
      )}

      <details className="text-sm">
        <summary className="w-fit cursor-pointer rounded-sm text-muted-foreground hover:text-foreground">
          Publication details
        </summary>
        <div className="mt-2">
          <dl className="grid gap-3 rounded-md border bg-muted/20 p-3 text-xs sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div>
              <dt className="text-muted-foreground">PO-set version</dt>
              <dd className="mt-0.5 font-medium">{`v${publication.po_set_version}`}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Series version</dt>
              <dd className="mt-0.5 font-medium">{`v${publication.series_version}`}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Published at</dt>
              <dd className="mt-0.5 font-medium">
                {formatPublishedTimestamp(publication.published_at)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Manifest hash</dt>
              <dd
                className="mt-0.5 font-mono font-medium"
                title={publication.input_hash ?? undefined}
              >
                {shortHash(publication.input_hash)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Rounding policy</dt>
              <dd className="mt-0.5 font-mono font-medium">
                {publication.rounding_policy ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Measured POs</dt>
              <dd className="mt-0.5 font-medium">
                {measuredCount === null
                  ? '—'
                  : `${measuredCount} / ${totalCount}`}
              </dd>
            </div>
          </dl>
        </div>
      </details>
    </CardHeader>
  );
});
