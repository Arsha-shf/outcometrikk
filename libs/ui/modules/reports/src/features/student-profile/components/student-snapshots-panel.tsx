'use client';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  createQueryState,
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
import { studentProfileErrorMessage } from '../profile';
import type { StudentPublication } from '../types';

const StudentPublicationsQuery = createQueryState({
  formatError: studentProfileErrorMessage,
});

/** Newest first. */
function sortArchive(publications: StudentPublication[]): StudentPublication[] {
  return [...publications].sort(
    (a, b) =>
      new Date(b.published_at).getTime() - new Date(a.published_at).getTime(),
  );
}

export function StudentSnapshotsPanel() {
  const publicationsQuery = useStudentPublications();
  const exportReport = useExportReport();
  const pending = exportReport.isPending ? exportReport.variables : undefined;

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
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Snapshot</TableHead>
                      <TableHead scope="col">PO set</TableHead>
                      <TableHead scope="col">Published at</TableHead>
                      <TableHead scope="col">Manifest hash</TableHead>
                      <TableHead scope="col">Status</TableHead>
                      <TableHead scope="col" className="text-right">
                        Export
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortArchive(publications).map((pub) => {
                      const label = `${formatScopeLabel(pub)}, series v${pub.series_version}`;
                      return (
                        <TableRow key={pub.id}>
                          <TableCell>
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
                          </TableCell>
                          <TableCell>{`v${pub.po_set_version}`}</TableCell>
                          <TableCell>
                            {formatPublishedTimestamp(pub.published_at)}
                          </TableCell>
                          <TableCell
                            className="font-mono text-xs"
                            title={pub.input_hash ?? undefined}
                          >
                            {shortHash(pub.input_hash)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={pub.stale ? 'destructive' : 'outline'}
                            >
                              {freshnessLabel(pub)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              {(['csv', 'pdf'] as const).map((format) => {
                                const busy =
                                  pending?.publicationId === pub.id &&
                                  pending.format === format;
                                return (
                                  <Button
                                    key={format}
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={exportReport.isPending}
                                    aria-busy={busy}
                                    aria-label={`Export ${format.toUpperCase()} for ${label}`}
                                    onClick={() => download(pub.id, format)}
                                  >
                                    {busy
                                      ? 'Preparing…'
                                      : `Export ${format.toUpperCase()}`}
                                  </Button>
                                );
                              })}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              {/* Always rendered so assistive technology announces changes. */}
              <p role="status" className="min-h-5 text-sm text-muted-foreground">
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
