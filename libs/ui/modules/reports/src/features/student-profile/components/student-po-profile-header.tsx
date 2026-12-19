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
  FieldDescription,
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
          <CardTitle>
            <h2 id={headingId} className="text-xl font-semibold">
              Program Outcome profile (PO1–PO11)
            </h2>
          </CardTitle>
          <CardDescription>
            Immutable published attainment across all 11 program outcomes.
            Unassessed outcomes appear as &ldquo;— Not assessed&rdquo;, never
            zero.
          </CardDescription>
        </div>
        <Badge variant={publication.stale ? 'destructive' : 'default'}>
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
        <FieldDescription>
          Switch between your historical published snapshots without altering
          immutable records.
        </FieldDescription>
      </Field>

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

      {publication.stale && (
        <Alert variant="destructive" role="status">
          <AlertTitle>Republication pending</AlertTitle>
          <AlertDescription>
            Source grades or syllabus mappings changed after this snapshot was
            published. Historical scores and evidence below remain unchanged
            until a new snapshot is published.
          </AlertDescription>
        </Alert>
      )}
    </CardHeader>
  );
});
