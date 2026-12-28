'use client';

import type { ReactNode } from 'react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  createQueryState,
} from '@outcometrik/ui';
import {
  useStudentPublicationProfile,
  useStudentPublications,
} from '../hooks/use-student-profile';
import { studentProfileErrorMessage } from '../errors';
import type { StudentPublication } from '../types';
import { StudentEvidenceDrawer } from './student-evidence-drawer';
import { StudentPoAttainmentChart } from './student-po-bar-chart';
import { StudentPOProfileHeader } from './student-po-profile-header';
import { StudentPOOverview } from './student-po-overview';
import { StudentPOProfileTable } from './student-po-profile-table';
import {
  comparableSnapshots,
  StudentSnapshotCompare,
} from './student-snapshot-compare';
import type { StudentPOProfileItem } from '../types';

type ProfileView = 'chart' | 'table' | 'map';
const StudentProfileQuery = createQueryState({
  formatError: studentProfileErrorMessage,
});
const StudentScoresQuery = createQueryState({
  formatError: studentProfileErrorMessage,
});
const EMPTY_PUBLICATIONS: StudentPublication[] = [];

export interface StudentPOProfileProps {
  /** Optional slot receiving the active publication ID (e.g. for wiring ExportPanel). */
  renderActions?: (publicationId: string | null) => ReactNode;
  /** Optional student outcome map, composed by the app from this publication's own items. */
  renderMap?: (
    items: readonly StudentPOProfileItem[],
    offeringLabel: string | null,
  ) => ReactNode;
  /** Optional callback notified whenever the selected publication changes. */
  onSelectedPublicationChange?: (publicationId: string | null) => void;
  /** Optional PO code whose evidence drawer is open on first render (deep links, tests). */
  initialExpandedCode?: string | null;
  /** Which view is shown first. Defaults to the chart. */
  initialView?: ProfileView;
}

export function StudentPOProfile({
  renderActions,
  renderMap,
  onSelectedPublicationChange,
  initialExpandedCode = null,
  initialView = 'chart',
}: StudentPOProfileProps) {
  const sectionHeadingId = useId();
  const publicationsQuery = useStudentPublications();
  const publications = publicationsQuery.data ?? EMPTY_PUBLICATIONS;

  const [selectedId, setSelectedId] = useState<string>('');
  const [view, setView] = useState<ProfileView>(initialView);
  const [openCode, setOpenCode] = useState<string | null>(initialExpandedCode);

  const [compareId, setCompareId] = useState('');

  // Radix only restores focus to its own trigger, so remember the opener.
  const openerRef = useRef<HTMLElement | null>(null);
  const openEvidence = useCallback((code: string, trigger: HTMLElement) => {
    openerRef.current = trigger;
    setOpenCode(code);
  }, []);

  const selectPublication = useCallback((id: string) => {
    setSelectedId(id);
    setOpenCode(null);
    setCompareId('');
  }, []);

  const activePublication: StudentPublication | null =
    publications.find((pub) => pub.id === selectedId) ??
    publications[0] ??
    null;

  const activePublicationId = activePublication?.id ?? null;

  useEffect(() => {
    onSelectedPublicationChange?.(activePublicationId);
  }, [activePublicationId, onSelectedPublicationChange]);

  const scoresQuery = useStudentPublicationProfile(activePublicationId);

  const comparable = activePublication
    ? comparableSnapshots(activePublication, publications)
    : [];
  const compared = comparable.find((pub) => pub.id === compareId) ?? null;
  const compareQuery = useStudentPublicationProfile(compared?.id ?? null);

  const profileItems = scoresQuery.data?.items ?? [];
  const measuredCount = scoresQuery.data?.measuredCount ?? null;

  const openItem = profileItems.find((item) => item.code === openCode) ?? null;

  return (
    <StudentProfileQuery
      query={publicationsQuery}
      isEmpty={(items) => items.length === 0}
    >
      <StudentProfileQuery.Loading>
        <section
          aria-labelledby={sectionHeadingId}
          className="flex flex-col gap-4"
        >
          <Card role="status" aria-live="polite">
            <CardHeader>
              <CardTitle>
                <h2 id={sectionHeadingId}>
                  Program Outcome profile (PO1–PO11)
                </h2>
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
      </StudentProfileQuery.Loading>
      <StudentProfileQuery.Error>
        {(_, message) => (
          <section
            aria-labelledby={sectionHeadingId}
            className="flex flex-col gap-4"
          >
            <h2 id={sectionHeadingId} className="text-section-title">
              Program Outcome profile (PO1–PO11)
            </h2>
            <Alert variant="destructive" role="alert">
              <AlertTitle>Unable to load published outcome profile</AlertTitle>
              <AlertDescription>{message}</AlertDescription>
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
        )}
      </StudentProfileQuery.Error>
      <StudentProfileQuery.Empty>
        <section
          aria-labelledby={sectionHeadingId}
          className="flex flex-col gap-4"
        >
          <Card>
            <CardHeader>
              <CardTitle>
                <h2 id={sectionHeadingId}>
                  Program Outcome profile (PO1–PO11)
                </h2>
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
                    Your PO1–PO11 profile and evidence breakdown will appear
                    here once your program publishes an official student
                    snapshot.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </CardContent>
          </Card>
          {renderActions?.(null)}
        </section>
      </StudentProfileQuery.Empty>
      <StudentProfileQuery.Ready>
        {() => {
          if (!activePublication) return null;
          return (
            <section
              aria-labelledby={sectionHeadingId}
              className="flex flex-col gap-6"
            >
              <Card>
                <StudentPOProfileHeader
                  headingId={sectionHeadingId}
                  publication={activePublication}
                  publications={publications}
                  measuredCount={measuredCount}
                  totalCount={profileItems.length}
                  onSelectPublication={selectPublication}
                />

                <CardContent className="flex flex-col gap-4">
                  <StudentScoresQuery query={scoresQuery}>
                    <StudentScoresQuery.Loading>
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
                    </StudentScoresQuery.Loading>
                    <StudentScoresQuery.Error>
                      {(_, message) => (
                        <Alert variant="destructive" role="alert">
                          <AlertTitle>
                            Unable to load snapshot scores
                          </AlertTitle>
                          <AlertDescription>{message}</AlertDescription>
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
                    </StudentScoresQuery.Error>
                    <StudentScoresQuery.Ready>
                      {() => (
                        <div className="flex flex-col gap-6">
                          <StudentPOOverview
                            items={profileItems}
                            threshold={activePublication.attainment_threshold}
                            onInspect={openEvidence}
                          />
                          <Tabs
                            value={view}
                            onValueChange={(value) => {
                              if (
                                value === 'chart' ||
                                value === 'table' ||
                                value === 'map'
                              ) {
                                setView(value);
                              }
                            }}
                          >
                            <TabsList
                              aria-label="Profile view"
                              className="h-auto max-w-full flex-wrap"
                            >
                              <TabsTrigger value="chart">
                                Chart view
                              </TabsTrigger>
                              <TabsTrigger value="table">
                                Data table view
                              </TabsTrigger>
                              {renderMap && (
                                <TabsTrigger value="map">
                                  Outcome map
                                </TabsTrigger>
                              )}
                            </TabsList>
                            <TabsContent value="chart" className="space-y-3">
                              <StudentSnapshotCompare
                                options={comparable}
                                value={compareId}
                                onChange={setCompareId}
                                failed={
                                  Boolean(compared) && compareQuery.isError
                                }
                              />
                              <StudentPoAttainmentChart
                                items={profileItems}
                                measuredCount={measuredCount ?? 0}
                                threshold={
                                  activePublication.attainment_threshold
                                }
                                onInspect={openEvidence}
                                compare={
                                  compared && compareQuery.data
                                    ? {
                                        items: compareQuery.data.items,
                                        label: `Series v${compared.series_version}`,
                                      }
                                    : undefined
                                }
                              />
                            </TabsContent>
                            <TabsContent value="table">
                              <StudentPOProfileTable
                                items={profileItems}
                                seriesVersion={activePublication.series_version}
                                poSetVersion={activePublication.po_set_version}
                                measuredCount={measuredCount ?? 0}
                                onInspect={openEvidence}
                              />
                            </TabsContent>
                            {renderMap && (
                              <TabsContent value="map">
                                {renderMap(
                                  profileItems,
                                  activePublication.offering_label,
                                )}
                              </TabsContent>
                            )}
                          </Tabs>
                        </div>
                      )}
                    </StudentScoresQuery.Ready>
                  </StudentScoresQuery>
                </CardContent>
              </Card>

              {openItem && (
                <StudentEvidenceDrawer
                  item={openItem}
                  publication={activePublication}
                  onClose={() => setOpenCode(null)}
                  returnFocusRef={openerRef}
                />
              )}

              {renderActions?.(activePublication.id)}
            </section>
          );
        }}
      </StudentProfileQuery.Ready>
    </StudentProfileQuery>
  );
}
