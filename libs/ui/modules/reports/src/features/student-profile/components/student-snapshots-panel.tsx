'use client';

import { useState } from 'react';
import {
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
import { ExportPanel } from '../../exports';
import { useStudentPublications } from '../hooks/use-student-profile';
import { studentProfileErrorMessage } from '../profile';
import type { StudentPublication } from '../types';

const StudentPublicationsQuery = createQueryState({
  formatError: studentProfileErrorMessage,
});

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
}

function formatScopeLabel(pub: StudentPublication): string {
  const scope =
    pub.scope_kind === 'offering'
      ? (pub.offering_label ?? 'Course offering')
      : `${pub.program_code ?? 'Program'} cumulative`;
  return pub.term_label ? `${scope} · ${pub.term_label}` : scope;
}

export function StudentSnapshotsPanel() {
  const publicationsQuery = useStudentPublications();
  const [selectedId, setSelectedId] = useState<string | null>(null);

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
        {(publications) => {
          const active =
            publications.find((pub) => pub.id === selectedId) ??
            publications[0];
          return (
            <div className="flex flex-col gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Published snapshots</CardTitle>
                  <CardDescription>
                    Select an immutable snapshot below to export its CSV or PDF
                    report.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead scope="col">Series</TableHead>
                          <TableHead scope="col">Scope</TableHead>
                          <TableHead scope="col">PO set</TableHead>
                          <TableHead scope="col">Published at</TableHead>
                          <TableHead scope="col">Status</TableHead>
                          <TableHead scope="col" className="text-right">
                            Action
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {publications.map((pub) => {
                          const isSelected = pub.id === active.id;
                          return (
                            <TableRow key={pub.id}>
                              <TableCell className="font-mono">
                                v{pub.series_version}
                              </TableCell>
                              <TableCell>{formatScopeLabel(pub)}</TableCell>
                              <TableCell>v{pub.po_set_version}</TableCell>
                              <TableCell>
                                {formatTimestamp(pub.published_at)}
                              </TableCell>
                              <TableCell>
                                {pub.stale ? (
                                  <Badge variant="destructive">Stale</Badge>
                                ) : (
                                  <Badge variant="outline">Current</Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={isSelected ? 'default' : 'outline'}
                                  onClick={() => setSelectedId(pub.id)}
                                >
                                  {isSelected ? 'Selected' : 'Select'}
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>

              <ExportPanel
                scope="student"
                publicationId={active.id}
                title={`Export snapshot v${active.series_version} (${formatScopeLabel(active)})`}
              />
            </div>
          );
        }}
      </StudentPublicationsQuery.Ready>
    </StudentPublicationsQuery>
  );
}
