'use client';

import type { ReactNode } from 'react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  DataTableBody,
  DataTableCaption,
  DataTableCell,
  DataTableContainer,
  DataTableContent,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Field,
  FieldDescription,
  FieldLabel,
  NativeSelect,
  NativeSelectOption,
  Skeleton,
} from '@outcometrik/ui';
import {
  formatPublishedTimestamp,
  formatSnapshotLabel,
  freshnessLabel,
  shortHash,
} from '../format';
import {
  useStudentPublicationScores,
  useStudentPublications,
} from '../hooks/use-student-profile';
import { buildStudentPOProfile, studentProfileErrorMessage } from '../profile';
import type { StudentPublication } from '../types';
import { StudentEvidenceDrawer } from './student-evidence-drawer';
import { statusBadgeVariant } from './student-evidence-drilldown';
import { StudentPoAttainmentChart } from './student-po-bar-chart';

type ProfileView = 'chart' | 'table';

export interface StudentPOProfileProps {
  /** Optional slot receiving the active publication ID (e.g. for wiring ExportPanel). */
  renderActions?: (publicationId: string | null) => ReactNode;
  /** Optional callback notified whenever the selected publication changes. */
  onSelectedPublicationChange?: (publicationId: string | null) => void;
  /** Optional PO code whose evidence drawer is open on first render (deep links, tests). */
  initialExpandedCode?: string | null;
  /** Which view is shown first. Defaults to the chart. */
  initialView?: ProfileView;
}

export function StudentPOProfile({
  renderActions,
  onSelectedPublicationChange,
  initialExpandedCode = null,
  initialView = 'chart',
}: StudentPOProfileProps) {
  const selectId = useId();
  const sectionHeadingId = useId();
  const publicationsQuery = useStudentPublications();
  const publications = useMemo(
    () => publicationsQuery.data ?? [],
    [publicationsQuery.data],
  );

  const [selectedId, setSelectedId] = useState<string>('');
  const [view, setView] = useState<ProfileView>(initialView);
  const [openCode, setOpenCode] = useState<string | null>(initialExpandedCode);

  // Radix only restores focus to its own trigger, so remember the opener.
  const openerRef = useRef<HTMLElement | null>(null);
  const openEvidence = (code: string, trigger: HTMLElement) => {
    openerRef.current = trigger;
    setOpenCode(code);
  };

  const activePublication: StudentPublication | null = useMemo(() => {
    if (publications.length === 0) return null;
    return publications.find((pub) => pub.id === selectedId) ?? publications[0];
  }, [publications, selectedId]);

  const activePublicationId = activePublication?.id ?? null;

  useEffect(() => {
    onSelectedPublicationChange?.(activePublicationId);
  }, [activePublicationId, onSelectedPublicationChange]);

  const scoresQuery = useStudentPublicationScores(activePublicationId);

  const profileItems = useMemo(() => {
    if (!activePublication || !scoresQuery.data) return [];
    return buildStudentPOProfile(
      scoresQuery.data,
      activePublication.program_outcomes,
    );
  }, [activePublication, scoresQuery.data]);

  const measuredCount = useMemo(
    () => profileItems.filter((item) => item.value !== null).length,
    [profileItems],
  );

  const openItem = useMemo(
    () => profileItems.find((item) => item.code === openCode) ?? null,
    [profileItems, openCode],
  );

  if (publicationsQuery.isPending) {
    return (
      <section
        aria-labelledby={sectionHeadingId}
        className="flex flex-col gap-4"
      >
        <Card role="status" aria-live="polite">
          <CardHeader>
            <CardTitle>
              <h2 id={sectionHeadingId}>Program Outcome profile (PO1–PO11)</h2>
            </CardTitle>
            <CardDescription>
              Loading published outcome snapshots…
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-40 w-full" />
          </CardContent>
        </Card>
      </section>
    );
  }

  if (publicationsQuery.isError) {
    return (
      <section
        aria-labelledby={sectionHeadingId}
        className="flex flex-col gap-4"
      >
        <h2 id={sectionHeadingId} className="text-xl font-semibold">
          Program Outcome profile (PO1–PO11)
        </h2>
        <Alert variant="destructive" role="alert">
          <AlertTitle>Unable to load published outcome profile</AlertTitle>
          <AlertDescription>
            <p>{studentProfileErrorMessage(publicationsQuery.error)}</p>
          </AlertDescription>
          <AlertAction>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void publicationsQuery.refetch()}
            >
              Try again
            </Button>
          </AlertAction>
        </Alert>
      </section>
    );
  }

  if (!activePublication) {
    return (
      <section
        aria-labelledby={sectionHeadingId}
        className="flex flex-col gap-4"
      >
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 id={sectionHeadingId}>Program Outcome profile (PO1–PO11)</h2>
            </CardTitle>
            <CardDescription>
              Published, traceable attainment across all eleven program
              outcomes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Empty>
              <EmptyHeader>
                <EmptyTitle>No published outcome snapshots yet</EmptyTitle>
                <EmptyDescription>
                  Your PO1–PO11 profile and evidence breakdown will appear here
                  once your program publishes an official student snapshot.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </CardContent>
        </Card>
        {renderActions?.(null)}
      </section>
    );
  }

  return (
    <section aria-labelledby={sectionHeadingId} className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle>
                <h2 id={sectionHeadingId}>
                  Program Outcome profile (PO1–PO11)
                </h2>
              </CardTitle>
              <CardDescription>
                Immutable published attainment across all 11 program outcomes.
                Unassessed outcomes appear as &ldquo;— Not assessed&rdquo;,
                never zero.
              </CardDescription>
            </div>
            <Badge
              variant={activePublication.stale ? 'destructive' : 'default'}
            >
              {freshnessLabel(activePublication)}
            </Badge>
          </div>

          <Field>
            <FieldLabel htmlFor={selectId}>Snapshot / term</FieldLabel>
            <NativeSelect
              id={selectId}
              value={activePublication.id}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setOpenCode(null);
              }}
            >
              {publications.map((pub) => (
                <NativeSelectOption key={pub.id} value={pub.id}>
                  {formatSnapshotLabel(pub)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldDescription>
              Switch between your historical published snapshots without
              altering immutable records.
            </FieldDescription>
          </Field>

          <dl className="grid gap-3 rounded-md border bg-muted/20 p-3 text-xs sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div>
              <dt className="text-muted-foreground">PO-set version</dt>
              <dd className="mt-0.5 font-medium">
                {`v${activePublication.po_set_version}`}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Series version</dt>
              <dd className="mt-0.5 font-medium">
                {`v${activePublication.series_version}`}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Published at</dt>
              <dd className="mt-0.5 font-medium">
                {formatPublishedTimestamp(activePublication.published_at)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Manifest hash</dt>
              <dd
                className="mt-0.5 font-mono font-medium"
                title={activePublication.input_hash ?? undefined}
              >
                {shortHash(activePublication.input_hash)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Rounding policy</dt>
              <dd className="mt-0.5 font-mono font-medium">
                {activePublication.rounding_policy ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Measured POs</dt>
              <dd className="mt-0.5 font-medium">
                {scoresQuery.data
                  ? `${measuredCount} / ${profileItems.length}`
                  : '—'}
              </dd>
            </div>
          </dl>

          {activePublication.stale && (
            <Alert variant="destructive" role="status">
              <AlertTitle>Republication pending</AlertTitle>
              <AlertDescription>
                Source grades or syllabus mappings changed after this snapshot
                was published. Historical scores and evidence below remain
                unchanged until a new snapshot is published.
              </AlertDescription>
            </Alert>
          )}
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {scoresQuery.isPending && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col gap-3"
            >
              <p className="text-sm text-muted-foreground">
                Loading published PO1–PO11 scores…
              </p>
              <Skeleton className="h-48 w-full" />
            </div>
          )}

          {scoresQuery.isError && (
            <Alert variant="destructive" role="alert">
              <AlertTitle>Unable to load snapshot scores</AlertTitle>
              <AlertDescription>
                <p>{studentProfileErrorMessage(scoresQuery.error)}</p>
              </AlertDescription>
              <AlertAction>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void scoresQuery.refetch()}
                >
                  Try again
                </Button>
              </AlertAction>
            </Alert>
          )}

          {scoresQuery.data && (
            <>
              <div
                role="group"
                aria-label="Profile view"
                className="flex flex-wrap gap-2"
              >
                <Button
                  type="button"
                  size="sm"
                  variant={view === 'chart' ? 'default' : 'outline'}
                  aria-pressed={view === 'chart'}
                  onClick={() => setView('chart')}
                >
                  Chart view
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={view === 'table' ? 'default' : 'outline'}
                  aria-pressed={view === 'table'}
                  onClick={() => setView('table')}
                >
                  Data table view
                </Button>
              </div>

              {view === 'chart' ? (
                <StudentPoAttainmentChart
                  items={profileItems}
                  measuredCount={measuredCount}
                  threshold={activePublication.attainment_threshold}
                  onInspect={openEvidence}
                />
              ) : (
                <DataTable>
                  <DataTableContainer>
                    <DataTableContent>
                      <DataTableCaption>
                        {`Published PO1–PO11 attainment (0–100 scale) for series v${activePublication.series_version}, PO set v${activePublication.po_set_version}. Measured outcomes: ${measuredCount} of ${profileItems.length}.`}
                      </DataTableCaption>
                      <DataTableHeader>
                        <DataTableRow interactive={false}>
                          <DataTableHead>Outcome</DataTableHead>
                          <DataTableHead numeric>Score (0–100)</DataTableHead>
                          <DataTableHead numeric>Coverage</DataTableHead>
                          <DataTableHead>Status</DataTableHead>
                          <DataTableHead>Evidence</DataTableHead>
                        </DataTableRow>
                      </DataTableHeader>
                      <DataTableBody>
                        {profileItems.map((item) => (
                          <DataTableRow key={item.code}>
                            <th
                              scope="row"
                              className="p-2 text-left align-middle font-medium"
                            >
                              <div className="font-mono font-semibold">
                                {item.code}
                              </div>
                              {item.label && (
                                <div className="text-xs font-normal text-muted-foreground">
                                  {item.label}
                                </div>
                              )}
                            </th>
                            <DataTableCell numeric className="font-medium">
                              {item.value === null
                                ? `— ${item.statusLabel}`
                                : item.displayValue}
                            </DataTableCell>
                            <DataTableCell numeric>
                              {item.coverageDisplay}
                            </DataTableCell>
                            <DataTableCell>
                              <Badge variant={statusBadgeVariant(item.status)}>
                                {item.statusLabel}
                              </Badge>
                            </DataTableCell>
                            <DataTableCell>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                aria-haspopup="dialog"
                                aria-label={`Inspect evidence for ${item.code}`}
                                onClick={(event) =>
                                  openEvidence(item.code, event.currentTarget)
                                }
                              >
                                Inspect evidence
                              </Button>
                            </DataTableCell>
                          </DataTableRow>
                        ))}
                      </DataTableBody>
                    </DataTableContent>
                  </DataTableContainer>
                </DataTable>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <StudentEvidenceDrawer
        item={openItem}
        publication={activePublication}
        onClose={() => setOpenCode(null)}
        returnFocusRef={openerRef}
      />

      {renderActions?.(activePublication.id)}
    </section>
  );
}
