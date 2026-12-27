'use client';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  createQueryState,
  RecordDataTable,
  DataTableRowActions,
} from '@outcometrik/ui';
import { exportErrorMessage, useExportReport } from '../../exports';
import type { ExportFormat } from '../../exports';
import {
  formatAcademicTerm,
  formatPublishedTimestamp,
  formatScopeLabel,
  freshnessLabel,
  shortHash,
} from '../format';
import { useStudentPublications } from '../hooks/use-student-profile';
import { studentProfileErrorMessage } from '../errors';
import type { StudentPublication } from '../types';

const StudentPublicationsQuery = createQueryState({
  formatError: studentProfileErrorMessage,
});

export function StudentSnapshotsPanel() {
  const publicationsQuery = useStudentPublications();
  const exportReport = useExportReport();

  const status = exportReport.isPending
    ? 'Preparing your report…'
    : exportReport.isSuccess
      ? `Downloaded ${exportReport.data.filename}.`
      : '';

  const download = (publicationId: string, format: ExportFormat) =>
    exportReport.mutate({ scope: 'student', publicationId, format });

  return (
    <StudentPublicationsQuery
      query={publicationsQuery}
      isEmpty={(items) => items.length === 0}
    >
      <StudentPublicationsQuery.Loading label="Loading published snapshots…" />
      <StudentPublicationsQuery.Error title="Unable to load published snapshots" />
      <StudentPublicationsQuery.Empty>
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No published snapshots yet</EmptyTitle>
            <EmptyDescription>
              Published Program Outcome snapshots and downloadable reports will
              appear here once your coordinator publishes results.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </StudentPublicationsQuery.Empty>
      <StudentPublicationsQuery.Ready<StudentPublication[]>>
        {(publications) => (
          <Card>
            <CardHeader>
              <CardTitle>Published snapshots</CardTitle>
              <CardDescription>
                Every immutable snapshot published for you, newest first.
                Downloads preserve traceability metadata and never show
                unassessed outcomes as zero.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <RecordDataTable
                rows={publications}
                itemLabel="snapshots"
                getRowId={(pub) => pub.id}
                getSearchText={(pub) =>
                  [
                    formatScopeLabel(pub),
                    formatAcademicTerm(pub.term_label),
                    pub.input_hash,
                    freshnessLabel(pub),
                  ].join(' ')
                }
                filters={[
                  {
                    key: 'status',
                    label: 'Status',
                    value: (pub) => freshnessLabel(pub),
                  },
                ]}
                columns={[
                  {
                    key: 'snapshot',
                    header: 'Snapshot',
                    value: (pub) => formatScopeLabel(pub),
                    cell: (pub) => (
                      <>
                        <div className="font-medium">
                          {formatScopeLabel(pub)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {[
                            formatAcademicTerm(pub.term_label),
                            `Series v${pub.series_version}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </>
                    ),
                  },
                  {
                    key: 'set',
                    header: 'PO set',
                    value: (pub) => pub.po_set_version,
                    cell: (pub) => `v${pub.po_set_version}`,
                  },
                  {
                    key: 'published',
                    header: 'Published at',
                    value: (pub) => Date.parse(pub.published_at),
                    cell: (pub) => formatPublishedTimestamp(pub.published_at),
                  },
                  {
                    key: 'hash',
                    header: 'Manifest hash',
                    value: (pub) => pub.input_hash,
                    cell: (pub) => (
                      <code title={pub.input_hash ?? undefined}>
                        {shortHash(pub.input_hash)}
                      </code>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    value: (pub) => freshnessLabel(pub),
                    cell: (pub) => (
                      <Badge variant={pub.stale ? 'destructive' : 'outline'}>
                        {freshnessLabel(pub)}
                      </Badge>
                    ),
                  },
                  {
                    key: 'actions',
                    header: 'Actions',
                    cell: (pub) => (
                      <DataTableRowActions
                        label={`Export actions for ${formatScopeLabel(pub)}, series v${pub.series_version}`}
                        actions={(['csv', 'pdf'] as const).map((format) => ({
                          label: `Export ${format.toUpperCase()}`,
                          disabled: exportReport.isPending,
                          onSelect: () => download(pub.id, format),
                        }))}
                      />
                    ),
                  },
                ]}
                defaultSort={{ key: 'published', direction: 'desc' }}
              />
              {/* Always rendered so assistive technology announces changes. */}
              <p
                role="status"
                className="min-h-5 text-sm text-muted-foreground"
              >
                {status}
              </p>
              {exportReport.isError && (
                <Alert variant="destructive">
                  <AlertTitle>Download failed</AlertTitle>
                  <AlertDescription>
                    {exportErrorMessage(exportReport.error)}
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        )}
      </StudentPublicationsQuery.Ready>
    </StudentPublicationsQuery>
  );
}
