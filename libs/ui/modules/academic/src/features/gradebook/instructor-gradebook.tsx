'use client';

import Link from 'next/link';
import { FileSpreadsheetIcon, LayersIcon, TableIcon } from 'lucide-react';
import { errorMessage, SessionMenu } from '@outcometrik/access';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Skeleton,
  StatCard,
  StatCardDescription,
  StatCardHeader,
  StatCardLabel,
  StatCardValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TableSkeleton,
  ErrorState,
} from '@outcometrik/ui';
import { RoleAccessGate, RoleMessageFrame } from '../role-access';
import { CsvGradeImportCard } from './csv-grade-import-card';
import { GradeBatchCard } from './gradebook-batch-card';
import { GradebookFiltersCard } from './gradebook-filters-card';
import { GradebookMatrixCard } from './gradebook-matrix-card';
import { useInstructorGradebook } from './use-instructor-gradebook';
import { StalePublicationsNotice } from './stale-publications-notice';

/**
 * Cohesive Coursewell × SevenUI instructor gradebook workspace presenting
 * unified context selection, live grading KPIs, and tabbed database table,
 * batch release controls, and CSV import workflows.
 */
export function InstructorGradebook({
  embedded = false,
  defaultOfferingId = '',
}: {
  embedded?: boolean;
  defaultOfferingId?: string;
} = {}) {
  const gb = useInstructorGradebook(defaultOfferingId);

  const loadingView = (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 p-8" role="status">
      <span className="sr-only">Loading gradebook…</span>
      <Skeleton className="h-12 w-72" />
      <Skeleton className="h-72 w-full" />
    </main>
  );

  if (!gb.session.isPending && gb.allowed && gb.workspace.isPending) {
    return loadingView;
  }

  const Container = embedded ? 'section' : 'main';
  const totalStudents = gb.sortedRoster.length;
  const gradedRatio =
    totalStudents > 0 ? Math.round((gb.gradedCount / totalStudents) * 100) : 0;

  return (
    <RoleAccessGate
      session={gb.session}
      allowed={gb.allowed}
      roleLabel="Instructor"
      layout="page"
      loadingFallback={loadingView}
    >
      {gb.workspace.isError ? (
        <RoleMessageFrame title="Could not load your offerings." layout="page">
          <ErrorState
            title="Unable to load offerings"
            message={errorMessage(gb.workspace.error)}
            onRetry={() => void gb.workspace.refetch()}
          />
        </RoleMessageFrame>
      ) : (
        <Container
          aria-label={embedded ? 'Gradebook operations' : undefined}
          className={
            embedded
              ? 'flex flex-col gap-5'
              : 'mx-auto flex min-h-svh max-w-7xl flex-col gap-5 p-6 md:p-8'
          }
        >
          {!embedded && (
            <header className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Teaching workspace
                </p>
                <h1 className="text-page-title text-foreground">Gradebook</h1>
              </div>
              <SessionMenu />
            </header>
          )}

          {gb.offerings.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No offerings are assigned to this account.
            </p>
          ) : (
            <>
              <GradebookFiltersCard
                offerings={gb.offerings}
                offeringId={gb.offeringId}
                selectedOfferingData={gb.selectedOfferingData}
                assessments={gb.assessments}
                assessmentChoice={gb.assessmentChoice}
                batches={gb.batches}
                selectedBatch={gb.selectedBatch}
                boardPending={gb.board.isPending}
                writesPending={gb.writesPending}
                onSelectOffering={gb.selectOffering}
                onSelectAssessment={gb.selectAssessment}
                onSelectBatch={gb.setBatchChoice}
              />

              {gb.board.isPending && (
                <TableSkeleton label="Loading gradebook…" columns={5} />
              )}
              {gb.board.isError && (
                <ErrorState
                  title="Unable to load the gradebook"
                  message={errorMessage(gb.board.error)}
                  onRetry={() => void gb.board.refetch()}
                />
              )}
              {gb.board.data && gb.assessments.length === 0 && (
                <Alert>
                  <AlertDescription>
                    No approved assessments are available for this offering. Ask
                    your coordinator to finish the syllabus assessment setup
                    before entering grades.
                  </AlertDescription>
                </Alert>
              )}

              {gb.board.data && gb.assessments.length > 0 && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <StatCard density="compact" tone="accent">
                      <StatCardHeader>
                        <StatCardLabel>Graded students</StatCardLabel>
                        <Badge variant="outline" className="tabular-mono">
                          {gradedRatio}%
                        </Badge>
                      </StatCardHeader>
                      <StatCardValue>
                        {gb.gradedCount}{' '}
                        <span className="text-sm font-normal text-muted-foreground">
                          / {totalStudents}
                        </span>
                      </StatCardValue>
                    </StatCard>

                    <StatCard density="compact">
                      <StatCardHeader>
                        <StatCardLabel>Pending review</StatCardLabel>
                        {gb.needsGradeCount > 0 ? (
                          <Badge variant="warning">Action needed</Badge>
                        ) : (
                          <Badge variant="success">Complete</Badge>
                        )}
                      </StatCardHeader>
                      <StatCardValue>{gb.needsGradeCount}</StatCardValue>
                      <StatCardDescription>
                        Enrolled students without full scores
                      </StatCardDescription>
                    </StatCard>

                    <StatCard density="compact">
                      <StatCardHeader>
                        <StatCardLabel>Active batch</StatCardLabel>
                        {gb.selectedBatch && (
                          <Badge
                            variant={
                              gb.selectedBatch.released_at
                                ? 'success'
                                : 'outline'
                            }
                          >
                            {gb.selectedBatch.released_at
                              ? 'Released'
                              : 'Draft'}
                          </Badge>
                        )}
                      </StatCardHeader>
                      <StatCardValue className="truncate text-lg">
                        {gb.selectedBatch?.name ?? 'None'}
                      </StatCardValue>
                      <StatCardDescription>
                        {gb.batches.length} total batch
                        {gb.batches.length === 1 ? '' : 'es'}
                      </StatCardDescription>
                    </StatCard>
                  </div>

                  <StalePublicationsNotice offeringId={gb.offeringId} />
                  <Tabs defaultValue="matrix" className="w-full">
                    <TabsList variant="line" className="w-full justify-start">
                      <TabsTrigger value="matrix">
                        <TableIcon className="size-3.5" aria-hidden="true" />
                        Gradebook matrix
                        {gb.dirtyCellKeys.length > 0 && (
                          <Badge variant="warning">
                            {gb.dirtyCellKeys.length} unsaved
                          </Badge>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="batches">
                        <LayersIcon className="size-3.5" aria-hidden="true" />
                        Batches &amp; release ({gb.batches.length})
                      </TabsTrigger>
                      <TabsTrigger value="import">
                        <FileSpreadsheetIcon
                          className="size-3.5"
                          aria-hidden="true"
                        />
                        CSV import
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="matrix" className="pt-3">
                      {gb.selectedBatch &&
                      gb.visibleAssessments.length > 0 &&
                      gb.selectedOfferingData ? (
                        <GradebookMatrixCard
                          offeringData={gb.selectedOfferingData}
                          selectedBatch={gb.selectedBatch}
                          batches={gb.batches}
                          visibleAssessments={gb.visibleAssessments}
                          sortedRoster={gb.sortedRoster}
                          filteredRoster={gb.filteredRoster}
                          visibleRoster={gb.pagination.items}
                          currentPage={gb.pagination.currentPage}
                          totalFilteredItems={gb.pagination.totalItems}
                          pageSize={gb.pageSize}
                          studentSearch={gb.studentSearch}
                          gradeFilter={gb.gradeFilter}
                          gradesByCell={gb.gradesByCell}
                          drafts={gb.drafts}
                          cellErrors={gb.cellErrors}
                          dirtyCellKeys={gb.dirtyCellKeys}
                          conflictCellKeys={gb.conflictCellKeys}
                          gradeSaveMessage={gb.gradeSaveMessage}
                          conflictAlertMessage={gb.conflictAlertMessage}
                          writesPending={gb.writesPending}
                          cellsLocked={gb.cellsLocked}
                          bulkSavePending={gb.bulkSaveMutation.isPending}
                          bulkSaveError={
                            gb.bulkSaveMutation.isError
                              ? gb.bulkSaveMutation.error
                              : null
                          }
                          onBulkSave={() => gb.bulkSaveMutation.mutate()}
                          onDiscardAllDrafts={gb.discardAllDrafts}
                          onRefreshLatestGrades={() =>
                            void gb.refreshLatestGrades()
                          }
                          onStudentSearchChange={gb.setStudentSearch}
                          onGradeFilterChange={gb.setGradeFilter}
                          onPageChange={gb.setPage}
                          onPageSizeChange={gb.setPageSize}
                          onDraftChange={gb.setCellDraft}
                          onDiscardDraft={gb.discardCellDraft}
                          onKeepDraft={gb.keepCellDraft}
                          onResolveConflict={gb.clearConflictAlert}
                          onSaveCell={gb.handleSaveCell}
                        />
                      ) : (
                        <Alert>
                          <AlertDescription>
                            Create or select a grade batch under Batches &amp;
                            release before entering grades.
                          </AlertDescription>
                        </Alert>
                      )}
                    </TabsContent>

                    <TabsContent value="batches" className="pt-3">
                      <GradeBatchCard
                        batches={gb.batches}
                        selectedBatch={gb.selectedBatch}
                        writesPending={gb.writesPending}
                        releasePending={gb.release.isPending}
                        releaseError={
                          gb.release.isError ? gb.release.error : null
                        }
                        addBatchPending={gb.addBatch.isPending}
                        addBatchError={
                          gb.addBatch.isError ? gb.addBatch.error : null
                        }
                        onSelectBatch={gb.setBatchChoice}
                        onCreateBatch={gb.handleCreateBatch}
                        onReleaseBatch={gb.handleReleaseBatch}
                      />
                    </TabsContent>

                    <TabsContent value="import" className="pt-3">
                      <CsvGradeImportCard
                        key={gb.offeringId}
                        offeringId={gb.offeringId}
                        batches={gb.batches}
                        onImported={gb.refreshBoard}
                      />
                    </TabsContent>
                  </Tabs>
                </>
              )}
            </>
          )}

          {!embedded && (
            <Button asChild variant="outline" className="self-start">
              <Link href="/instructor">Back to instructor dashboard</Link>
            </Button>
          )}
        </Container>
      )}
    </RoleAccessGate>
  );
}
