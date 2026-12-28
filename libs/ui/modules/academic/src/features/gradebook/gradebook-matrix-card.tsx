'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2Icon, SearchIcon } from 'lucide-react';
import { errorMessage } from '@outcometrik/access';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableContainer,
  DataTableContent,
  DataTableHead,
  DataTableHeader,
  DataTablePagination,
  DataTableRow,
  DataTableSelectAll,
  DataTableSelectRow,
  DataTableToolbar,
  Input,
  Kbd,
  KbdGroup,
  LayerCard,
  LayerCardAction,
  LayerCardDescription,
  LayerCardFooter,
  LayerCardHeader,
  LayerCardPanel,
  LayerCardTitle,
  SearchableDropdown,
  sortDataRows,
  type DataTableSort,
} from '@outcometrik/ui';
import type { InstructorOffering } from '../workspace/api';
import type { ApprovedAssessment, GradeBatch, GradeRecord } from './api';
import { GradeMatrixCell, type SaveCellInput } from './grade-matrix-cell';
import type { GradeDraft } from './gradebook-math';
import { StudentRowPreview } from './student-row-preview';

/**
 * Clean, database-first student×assessment gradebook table with sticky student column,
 * avatar initials, compact search/filter toolbar, bulk save bar, and DataTable pagination.
 */
export function GradebookMatrixCard({
  offeringData,
  selectedBatch,
  batches,
  visibleAssessments,
  sortedRoster,
  filteredRoster,
  visibleRoster,
  currentPage,
  totalFilteredItems,
  pageSize,
  studentSearch,
  gradeFilter,
  gradesByCell,
  drafts,
  cellErrors,
  dirtyCellKeys,
  conflictCellKeys,
  gradeSaveMessage,
  conflictAlertMessage,
  writesPending,
  cellsLocked,
  bulkSavePending,
  bulkSaveError,
  onBulkSave,
  onDiscardAllDrafts,
  onRefreshLatestGrades,
  onStudentSearchChange,
  onGradeFilterChange,
  onPageChange,
  onPageSizeChange,
  onDraftChange,
  onDiscardDraft,
  onKeepDraft,
  onResolveConflict,
  onSaveCell,
}: {
  offeringData: InstructorOffering;
  selectedBatch: GradeBatch;
  batches: GradeBatch[];
  visibleAssessments: ApprovedAssessment[];
  sortedRoster: InstructorOffering['roster'];
  filteredRoster: InstructorOffering['roster'];
  visibleRoster: InstructorOffering['roster'];
  currentPage: number;
  totalFilteredItems: number;
  pageSize: number;
  studentSearch: string;
  gradeFilter: 'all' | 'graded' | 'needs-grade';
  gradesByCell: Map<string, GradeRecord>;
  drafts: Record<string, GradeDraft>;
  cellErrors: Record<string, string>;
  dirtyCellKeys: string[];
  conflictCellKeys: string[];
  gradeSaveMessage: string;
  conflictAlertMessage: string;
  writesPending: boolean;
  cellsLocked: boolean;
  bulkSavePending: boolean;
  bulkSaveError: unknown;
  onBulkSave: () => void;
  onDiscardAllDrafts: () => void;
  onRefreshLatestGrades: () => void;
  onStudentSearchChange: (value: string) => void;
  onGradeFilterChange: (value: 'all' | 'graded' | 'needs-grade') => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onDraftChange: (cellKey: string, nextDraft: GradeDraft) => void;
  onDiscardDraft: (cellKey: string) => void;
  onKeepDraft: (cellKey: string) => void;
  onResolveConflict: () => void;
  onSaveCell: (input: SaveCellInput) => Promise<unknown>;
}) {
  const errorList = Object.entries(cellErrors);
  const [sort, setSort] = useState<DataTableSort | null>(null);

  const displayedRoster = useMemo(
    () =>
      sortDataRows(visibleRoster, sort, {
        student: (row) => row.name.toLowerCase(),
        status: (row) => row.status,
      }),
    [visibleRoster, sort],
  );
  const displayedRowIds = useMemo(
    () => displayedRoster.map((row) => row.enrollment_id),
    [displayedRoster],
  );

  return (
    <LayerCard size="sm">
      <LayerCardHeader>
        <LayerCardTitle>
          {visibleAssessments.length === 1
            ? `${visibleAssessments[0].title} roster`
            : 'Roster × assessment gradebook matrix'}
        </LayerCardTitle>
        <LayerCardDescription>
          {offeringData.label} · {selectedBatch.name} · {sortedRoster.length}{' '}
          students · {visibleAssessments.length} assessment
          {visibleAssessments.length === 1 ? '' : 's'}
        </LayerCardDescription>
        <LayerCardAction className="flex flex-wrap items-center gap-2">
          {dirtyCellKeys.length > 0 && (
            <>
              <Badge variant="warning">
                {dirtyCellKeys.length} unsaved cell
                {dirtyCellKeys.length === 1 ? '' : 's'}
              </Badge>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onDiscardAllDrafts}
                disabled={writesPending}
              >
                Discard
              </Button>
            </>
          )}
          {conflictCellKeys.length > 0 && (
            <Badge variant="destructive">
              {conflictCellKeys.length} conflict
              {conflictCellKeys.length === 1 ? '' : 's'} to resolve
            </Badge>
          )}
          <Button
            type="button"
            size="sm"
            onClick={onBulkSave}
            disabled={
              !dirtyCellKeys.length ||
              conflictCellKeys.length > 0 ||
              writesPending
            }
          >
            <CheckCircle2Icon className="size-3.5" aria-hidden="true" />
            {bulkSavePending
              ? 'Saving…'
              : `Save all changes${dirtyCellKeys.length > 0 ? ` (${dirtyCellKeys.length})` : ''}`}
          </Button>
        </LayerCardAction>
      </LayerCardHeader>

      <LayerCardPanel className="space-y-4">
        <DataTableToolbar>
          <div className="relative flex w-full items-center sm:max-w-xs">
            <SearchIcon
              className="pointer-events-none absolute left-3 size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="gradebook-student-search"
              type="search"
              aria-label="Find a student"
              placeholder="Search student name…"
              value={studentSearch}
              onChange={(event) => {
                onPageChange(1);
                onStudentSearchChange(event.target.value);
              }}
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SearchableDropdown
              id="gradebook-grade-filter"
              aria-label="Show students"
              size="sm"
              align="end"
              value={gradeFilter}
              onValueChange={(nextValue) => {
                onPageChange(1);
                onGradeFilterChange(
                  nextValue as 'all' | 'graded' | 'needs-grade',
                );
              }}
              searchable={false}
              options={[
                { value: 'all', label: 'All students' },
                { value: 'needs-grade', label: 'Needs grading (enrolled)' },
                { value: 'graded', label: 'Grade entered' },
              ]}
              className="w-44"
            />

            <SearchableDropdown
              id="gradebook-page-size"
              aria-label="Rows per page"
              size="sm"
              align="end"
              value={String(pageSize)}
              onValueChange={(nextValue) => {
                onPageChange(1);
                onPageSizeChange(Number(nextValue));
              }}
              searchable={false}
              options={[5, 10, 25, 50].map((size) => ({
                value: String(size),
                label: `${size} / page`,
              }))}
              className="w-28"
              contentClassName="min-w-[120px]"
            />
          </div>
        </DataTableToolbar>

        {conflictAlertMessage && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span role="alert" className="font-medium">
                {conflictAlertMessage}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRefreshLatestGrades}
              >
                Refresh latest grades
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {errorList.length > 0 && (
          <Alert variant="destructive">
            <AlertDescription>
              <div role="alert" className="flex flex-col gap-1">
                <p className="font-medium">
                  Grade validation failed ({errorList.length} cell
                  {errorList.length === 1 ? '' : 's'}). Valid drafts remain
                  preserved:
                </p>
                <ul className="list-disc pl-5 text-xs">
                  {errorList.map(([key, msg]) => (
                    <li key={key}>{msg}</li>
                  ))}
                </ul>
              </div>
            </AlertDescription>
          </Alert>
        )}

        {Boolean(bulkSaveError) &&
          !conflictAlertMessage &&
          errorList.length === 0 && (
            <p role="alert" className="text-xs text-destructive">
              {errorMessage(bulkSaveError)}
            </p>
          )}

        {gradeSaveMessage && (
          <p
            role="status"
            aria-live="polite"
            className="text-xs font-medium text-muted-foreground"
          >
            {gradeSaveMessage}
          </p>
        )}

        {sortedRoster.length > 0 ? (
          filteredRoster.length > 0 ? (
            <DataTable
              density="compact"
              sort={sort}
              onSortChange={setSort}
              page={currentPage}
              pageSize={pageSize}
              totalCount={totalFilteredItems}
              onPageChange={onPageChange}
            >
              <DataTableContainer className="max-h-[70svh] scroll-pt-10 scroll-pl-64 overflow-auto shadow-none">
                <DataTableContent aria-label="Instructor gradebook matrix">
                  <DataTableHeader className="z-30 bg-[var(--surface-tray,var(--surface-subtle))]">
                    <DataTableRow interactive={false}>
                      <DataTableHead
                        scope="col"
                        className="sticky left-0 z-20 w-9 min-w-9 bg-[var(--surface-tray,var(--surface-subtle))] pr-0 pl-3"
                      >
                        <DataTableSelectAll
                          rowIds={displayedRowIds}
                          label="Select all visible students"
                        />
                      </DataTableHead>
                      <DataTableHead
                        scope="col"
                        sortKey="student"
                        className="sticky left-9 z-20 w-full min-w-52 bg-[var(--surface-tray,var(--surface-subtle))]"
                      >
                        Student
                      </DataTableHead>
                      <DataTableHead
                        scope="col"
                        sortKey="status"
                        className="w-px whitespace-nowrap"
                      >
                        Status
                      </DataTableHead>
                      {visibleAssessments.map((asmt) => (
                        <DataTableHead
                          key={asmt.id}
                          scope="col"
                          className="w-px border-l border-[var(--hairline,var(--border))]/70 whitespace-nowrap"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-foreground/90">
                              {asmt.title}
                            </span>
                            <span className="tabular-mono text-[11px] font-normal text-muted-foreground">
                              / {asmt.points_possible}
                            </span>
                          </div>
                        </DataTableHead>
                      ))}
                    </DataTableRow>
                  </DataTableHeader>
                  <DataTableBody>
                    {displayedRoster.map((student, rowIdx) => (
                      <DataTableRow
                        key={student.enrollment_id}
                        rowId={student.enrollment_id}
                      >
                        <DataTableCell className="sticky left-0 z-10 w-9 bg-[var(--surface-panel,var(--card))] py-1 pr-0 pl-3 align-middle group-hover/row:[background-image:linear-gradient(var(--surface-hover),var(--surface-hover))] group-data-[state=selected]/row:[background-image:linear-gradient(var(--accent-soft),var(--accent-soft))]">
                          <DataTableSelectRow
                            rowId={student.enrollment_id}
                            label={`Select ${student.name}`}
                          />
                        </DataTableCell>
                        <DataTableCell className="sticky left-9 z-10 min-w-52 bg-[var(--surface-panel,var(--card))] py-1 align-middle group-hover/row:[background-image:linear-gradient(var(--surface-hover),var(--surface-hover))] group-data-[state=selected]/row:[background-image:linear-gradient(var(--accent-soft),var(--accent-soft))]">
                          <StudentRowPreview
                            student={student}
                            rowIndex={rowIdx}
                            visibleAssessments={visibleAssessments}
                            gradesByCell={gradesByCell}
                            drafts={drafts}
                          />
                        </DataTableCell>
                        <DataTableCell className="w-px py-1 align-middle whitespace-nowrap">
                          <Badge
                            variant={
                              student.status === 'enrolled'
                                ? 'success'
                                : 'secondary'
                            }
                          >
                            {student.status}
                          </Badge>
                        </DataTableCell>
                        {visibleAssessments.map((asmt, colIdx) => {
                          const cellKey = `${student.enrollment_id}:${asmt.id}`;
                          const existing = gradesByCell.get(cellKey);
                          const cellBatch = existing
                            ? batches.find((b) => b.id === existing.batch)
                            : selectedBatch;
                          return (
                            <GradeMatrixCell
                              key={cellKey}
                              enrollmentId={student.enrollment_id}
                              studentName={student.name}
                              enrollmentStatus={student.status}
                              assessment={asmt}
                              rowIndex={rowIdx}
                              colIndex={colIdx}
                              rowCount={displayedRoster.length}
                              colCount={visibleAssessments.length}
                              batch={cellBatch}
                              grade={existing}
                              draftOverlay={drafts[cellKey]}
                              cellError={cellErrors[cellKey] ?? null}
                              onDraftChange={onDraftChange}
                              onDiscardDraft={onDiscardDraft}
                              onKeepDraft={onKeepDraft}
                              onResolveConflict={onResolveConflict}
                              onSaveCell={onSaveCell}
                              cellsLocked={cellsLocked}
                            />
                          );
                        })}
                      </DataTableRow>
                    ))}
                  </DataTableBody>
                </DataTableContent>
              </DataTableContainer>
              <DataTablePagination itemLabel="matching students" />
            </DataTable>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No students match the current search and grade filters.
            </p>
          )
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No students are enrolled in this offering.
          </p>
        )}
      </LayerCardPanel>

      <LayerCardFooter className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-1.5">
          <span>Shortcuts:</span>
          <Kbd>Tab</Kbd>
          <span>next field</span>
          <KbdGroup>
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
          </KbdGroup>
          <span>student</span>
          <KbdGroup>
            <Kbd>Alt</Kbd>
            <span>+</span>
            <Kbd>Arrows</Kbd>
          </KbdGroup>
          <span>jump cell</span>
          <Kbd>Enter</Kbd>
          <span>save and go down</span>
          <Kbd>Esc</Kbd>
          <span>reset</span>
        </span>
        <span>Zero scores (0) remain distinct from missing &amp; exempt.</span>
      </LayerCardFooter>
    </LayerCard>
  );
}
