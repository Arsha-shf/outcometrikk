'use client';

import Link from 'next/link';
import { memo, useState } from 'react';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
  StatusDot,
  RecordDataTable,
  DataTableRowActions,
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogContent,
  DialogDescription,
  type QueryLike,
} from '@outcometrik/ui';
import { StaleTag } from '../../status-tags';
import { AcademicQuery } from '../../academic-query';
import {
  resolvePublicationFreshness,
  type GovernancePublication,
} from '../publications-api';

function shortHash(hash: string): string {
  return hash.length > 12 ? hash.slice(0, 12) : hash;
}

interface PublicationSeriesTableProps {
  publicationsQuery: QueryLike<GovernancePublication[]>;
  publications: GovernancePublication[];
}

export const PublicationSeriesTable = memo(function PublicationSeriesTable({
  publicationsQuery,
  publications,
}: PublicationSeriesTableProps) {
  const [preview, setPreview] = useState<GovernancePublication | null>(null);
  return (
    <Card className="border-border bg-card shadow-[var(--shadow-sm)]">
      <CardHeader className="border-b border-border/70 pb-4">
        <CardTitle>
          <h2 className="text-section-title">Immutable publication series</h2>
        </CardTitle>
        <CardDescription>
          Historical and current snapshots with cryptographic input manifest
          hashes. Publishing a new series clears STALE status without altering
          prior series.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AcademicQuery
          query={publicationsQuery}
          isEmpty={(rows) => rows.length === 0}
        >
          <AcademicQuery.Loading>
            <div className="space-y-2" role="status">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          </AcademicQuery.Loading>

          <AcademicQuery.Error title="Unable to load publications" />

          <AcademicQuery.Empty>
            <Empty>
              <EmptyHeader>
                <EmptyTitle>No publications yet</EmptyTitle>
                <EmptyDescription>
                  Run calculation and publish Series v1 to create the first
                  immutable outcome snapshot for this program.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </AcademicQuery.Empty>

          <AcademicQuery.Ready>
            <RecordDataTable
              rows={publications}
              caption="Immutable publication series for the selected program."
              itemLabel="publications"
              getRowId={(pub) => pub.id}
              getSearchText={(pub) =>
                [
                  pub.id,
                  pub.series_version,
                  pub.po_set_version,
                  pub.offering_label,
                  pub.term_label,
                  pub.audience,
                  pub.input_hash,
                  pub.published_at,
                ].join(' ')
              }
              filters={[
                {
                  key: 'audience',
                  label: 'Audience',
                  value: (pub) => pub.audience,
                },
                {
                  key: 'freshness',
                  label: 'Freshness',
                  value: (pub) =>
                    resolvePublicationFreshness(pub, publications),
                },
              ]}
              columns={[
                {
                  key: 'series',
                  header: 'Series',
                  rowHeader: true,
                  value: (pub) => pub.series_version,
                  cell: (pub) => (
                    <span>
                      Series v{pub.series_version}
                      <small className="block text-muted-foreground">
                        {pub.id.slice(0, 8)}
                      </small>
                    </span>
                  ),
                },
                {
                  key: 'scope',
                  header: 'Scope & term',
                  value: (pub) => pub.offering_label ?? 'Program cumulative',
                  cell: (pub) => (
                    <span>
                      {pub.offering_label ?? 'Program cumulative'}
                      <small className="block text-muted-foreground">
                        {pub.term_label ?? 'All terms'}
                      </small>
                    </span>
                  ),
                },
                {
                  key: 'po',
                  header: 'PO-Set',
                  value: (pub) => pub.po_set_version,
                  cell: (pub) => `PO-Set v${pub.po_set_version}`,
                },
                {
                  key: 'audience',
                  header: 'Audience',
                  value: (pub) => pub.audience,
                  cell: (pub) => pub.audience,
                },
                {
                  key: 'freshness',
                  header: 'Freshness',
                  value: (pub) =>
                    resolvePublicationFreshness(pub, publications),
                  cell: (pub) => {
                    const freshness = resolvePublicationFreshness(
                      pub,
                      publications,
                    );
                    if (freshness === 'current')
                      return <StatusDot variant="success" label="Current" />;
                    if (freshness === 'stale')
                      return <StaleTag label="Stale" />;
                    return <StatusDot variant="neutral" label="Historical" />;
                  },
                },
                {
                  key: 'published',
                  header: 'Published at',
                  value: (pub) => pub.published_at,
                  cell: (pub) =>
                    pub.published_at?.slice(0, 16).replace('T', ' ') ?? '—',
                },
                {
                  key: 'hash',
                  header: 'Manifest hash',
                  value: (pub) => pub.input_hash,
                  cell: (pub) => (
                    <span title={pub.input_hash}>
                      {shortHash(pub.input_hash)}
                    </span>
                  ),
                },
                {
                  key: 'actions',
                  header: 'Actions',
                  cell: (pub) => (
                    <DataTableRowActions
                      label={`Actions for series v${pub.series_version}`}
                      actions={[
                        {
                          label: 'Preview publication',
                          onSelect: () => setPreview(pub),
                        },
                      ]}
                    />
                  ),
                },
              ]}
            />
            <Dialog
              open={!!preview}
              onOpenChange={(open) => !open && setPreview(null)}
            >
              <DialogContent variant="drawer-right">
                {preview && (
                  <>
                    <DialogHeader>
                      <DialogTitle>
                        Series v{preview.series_version}
                      </DialogTitle>
                      <DialogDescription>
                        {preview.offering_label ?? 'Program cumulative'} ·{' '}
                        {preview.term_label ?? 'All terms'}
                      </DialogDescription>
                    </DialogHeader>
                    <dl className="grid gap-2 text-sm">
                      <div>
                        <dt>Audience</dt>
                        <dd>{preview.audience}</dd>
                      </div>
                      <div>
                        <dt>PO set</dt>
                        <dd>Version {preview.po_set_version}</dd>
                      </div>
                      <div>
                        <dt>Manifest hash</dt>
                        <dd className="break-all font-mono">
                          {preview.input_hash}
                        </dd>
                      </div>
                    </dl>
                    <Button asChild>
                      <Link
                        href={`/coordinator/analytics?program=${encodeURIComponent(preview.program)}&publication=${encodeURIComponent(preview.id)}`}
                      >
                        Open full analytics
                      </Link>
                    </Button>
                  </>
                )}
              </DialogContent>
            </Dialog>
          </AcademicQuery.Ready>
        </AcademicQuery>
      </CardContent>
    </Card>
  );
});
