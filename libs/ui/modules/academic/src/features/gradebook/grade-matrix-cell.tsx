'use client';

import { memo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckIcon, RotateCcwIcon } from 'lucide-react';
import { ApiError } from '@outcometrik/api';
import { errorMessage } from '@outcometrik/access';
import {
  Badge,
  Button,
  DataTableCell,
  FieldLabel,
  Input,
  NativeSelect,
  NativeSelectOption,
  RecordStateBadge,
  ScoreBar,
  toScore,
  type RecordState,
} from '@outcometrik/ui';
import type {
  ApprovedAssessment,
  GradeBatch,
  GradeRecord,
  GradeState,
} from './api';
import { GradeHistoryDrawer } from './grade-history-drawer';
import {
  GRADE_STATES,
  computeNextGridCell,
  isDraftDirty,
  isDraftStale,
  stateLabel,
  validateGradeDraft,
  type GradeDraft,
} from './gradebook-math';

export interface SaveCellInput {
  cellKey: string;
  grade: GradeRecord | undefined;
  draft: GradeDraft;
  enrollmentId: string;
  assessment: ApprovedAssessment;
  batch: GradeBatch | undefined;
  studentName: string;
}

function resolveStatusPill(
  grade: GradeRecord | undefined,
  enrollmentStatus: string,
  dirty: boolean,
  isInvalid: boolean,
):
  | { state: RecordState; label?: string }
  | {
      state?: never;
      label: string;
      variant: 'secondary' | 'destructive' | 'warning';
    }
  | null {
  if (isInvalid) return { label: 'Invalid', variant: 'destructive' };
  if (dirty) return { label: 'Unsaved', variant: 'warning' };
  if (grade?.state === 'scored' && Number(grade.points_earned) === 0) {
    return { state: 'zero' };
  }
  if (grade?.state === 'missing') {
    return { state: 'absent' };
  }
  if (grade?.state === 'exempt') {
    return { state: 'exempt' };
  }
  if (grade?.state === 'withdrawn' || enrollmentStatus === 'withdrawn') {
    return { state: 'withdrawn' };
  }
  if (grade?.state === 'incomplete') {
    return { label: 'Incomplete', variant: 'secondary' };
  }
  return null;
}

function isInvalidScore(points: string, limit: string) {
  const value = Number(points);
  return !(Number(limit) > 0 && value >= 0 && value <= Number(limit));
}

/**
 * Single-line spreadsheet database table cell (~42px row height) with inline
 * score input, state selector, arrow-key navigation, dirty actions, and drawer history.
 */
export const GradeMatrixCell = memo(function GradeMatrixCell({
  enrollmentId,
  studentName,
  enrollmentStatus,
  assessment,
  rowIndex,
  colIndex,
  rowCount,
  colCount,
  batch,
  grade,
  draftOverlay,
  cellError,
  onDraftChange,
  onDiscardDraft,
  onKeepDraft,
  onResolveConflict,
  onSaveCell,
  cellsLocked,
}: {
  enrollmentId: string;
  studentName: string;
  enrollmentStatus: string;
  assessment: ApprovedAssessment;
  rowIndex: number;
  colIndex: number;
  rowCount: number;
  colCount: number;
  batch: GradeBatch | undefined;
  grade: GradeRecord | undefined;
  draftOverlay: GradeDraft | undefined;
  cellError: string | null;
  onDraftChange: (cellKey: string, nextDraft: GradeDraft) => void;
  onDiscardDraft: (cellKey: string) => void;
  onKeepDraft: (cellKey: string) => void;
  onResolveConflict: () => void;
  onSaveCell: (params: SaveCellInput) => Promise<unknown>;
  cellsLocked: boolean;
}) {
  const cellKey = `${enrollmentId}:${assessment.id}`;
  const defaultDraft: GradeDraft = {
    state: grade?.state ?? 'scored',
    points: grade?.points_earned ?? '',
    reason: '',
  };
  const draft = draftOverlay ?? defaultDraft;
  const { state, points, reason } = draft;
  const [historyOpen, setHistoryOpen] = useState(false);

  const save = useMutation({
    mutationFn: () =>
      onSaveCell({
        cellKey,
        grade,
        draft,
        enrollmentId,
        assessment,
        batch,
        studentName,
      }),
  });

  const scoreLimit = grade?.points_possible ?? assessment.points_possible;
  const batchIsReleased = Boolean(batch?.released_at);
  const correctionIsReleased = grade?.batch === batch?.id && batchIsReleased;
  const reasonRequired = Boolean(
    grade ? correctionIsReleased : batchIsReleased,
  );
  const canSave =
    enrollmentStatus === 'enrolled' && (Boolean(grade) || Boolean(batch));
  const dirty = isDraftDirty(draftOverlay, grade);

  const stale = isDraftStale(draftOverlay, grade);
  // Locked inputs stay focusable (read-only), so saving never drops focus.
  const locked = cellsLocked || save.isPending;

  function updateDraft(patch: Partial<GradeDraft>) {
    if (locked) return;
    save.reset();
    onDraftChange(cellKey, { ...draft, ...patch });
  }

  // Only a scored grade carries points; the server rejects anything else.
  function changeState(next: GradeState) {
    updateDraft({
      state: next,
      points:
        next === 'scored' && grade?.state === 'scored'
          ? (grade.points_earned ?? '')
          : '',
    });
  }

  function discard() {
    save.reset();
    onDiscardDraft(cellKey);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!locked && !stale) save.mutate();
  }

  function moveFocus(origin: HTMLElement, key: string) {
    const table = origin.closest('table');
    let position = { rowIndex, colIndex };
    for (;;) {
      const next = computeNextGridCell(
        position.rowIndex,
        position.colIndex,
        rowCount,
        colCount,
        key,
      );
      if (
        !next ||
        (next.rowIndex === position.rowIndex &&
          next.colIndex === position.colIndex)
      ) {
        return;
      }
      const target = table?.querySelector<HTMLElement>(
        `[data-grid-focus="${next.rowIndex}-${next.colIndex}"]`,
      );
      // Withdrawn students' cells are disabled: step over them.
      if (target && !target.matches(':disabled')) {
        target.focus();
        if (target instanceof HTMLInputElement) target.select();
        return;
      }
      position = next;
    }
  }

  function handleCellKeyDown(event: KeyboardEvent<HTMLElement>) {
    const target = event.currentTarget;
    if (event.key === 'Escape' && draftOverlay) {
      event.preventDefault();
      discard();
      return;
    }
    if (event.key === 'Enter') {
      // Spreadsheet behaviour: save if changed, then go to the next student.
      event.preventDefault();
      if (locked || stale) return;
      if (dirty) {
        save.mutate();
        const check = validateGradeDraft({
          draft,
          scoreLimit,
          reasonRequired,
        });
        if (!check.valid) return;
      }
      moveFocus(target, 'ArrowDown');
      return;
    }
    const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
    const isTextField =
      target instanceof HTMLInputElement && target.type === 'text';
    // Plain up/down in a number input would silently change the score.
    const jump =
      event.altKey ||
      (event.ctrlKey && !isTextField) ||
      (vertical &&
        !event.shiftKey &&
        target instanceof HTMLInputElement &&
        target.type === 'number');
    if (jump && event.key.startsWith('Arrow')) {
      event.preventDefault();
      moveFocus(target, event.key);
    }
  }

  // Follows what is typed, so a slip such as 9 for 90 shows before saving.
  const percent =
    points.trim() !== '' && !isInvalidScore(points, scoreLimit)
      ? toScore((Number(points) / Number(scoreLimit)) * 100)
      : null;

  const inputIdSuffix = `${enrollmentId}-${assessment.id}`;
  const isInvalid = Boolean(cellError);
  const statusPill = resolveStatusPill(
    grade,
    enrollmentStatus,
    dirty,
    isInvalid,
  );

  return (
    <DataTableCell
      data-grid-cell={`${rowIndex}-${colIndex}`}
      data-unsaved={dirty ? 'true' : undefined}
      className={`w-px border-l border-[var(--hairline,var(--border))] px-2.5 py-1.5 align-middle whitespace-nowrap ${
        isInvalid || stale
          ? 'bg-destructive/5 ring-1 ring-inset ring-destructive/40'
          : dirty
            ? 'bg-[var(--accent-soft)]/35 shadow-[inset_3px_0_0_var(--accent-primary)]'
            : save.isSuccess
              ? 'motion-saved'
              : ''
      }`}
    >
      {/* Screen-reader readout preserving exact grade & batch state context */}
      <span className="sr-only">
        {grade
          ? grade.state === 'scored'
            ? `${grade.points_earned} / ${grade.points_possible}`
            : stateLabel(grade.state)
          : 'Not entered'}
        {batch ? (batchIsReleased ? ' Released' : ' Unreleased (draft)') : ''}
      </span>

      <form onSubmit={submit} className="inline-flex flex-col gap-1" noValidate>
        <div className="flex items-center gap-1.5">
          {state === 'scored' && (
            <>
              <FieldLabel
                htmlFor={`points-${inputIdSuffix}`}
                className="sr-only"
              >
                Points earned for {studentName} (out of {scoreLimit})
              </FieldLabel>
              <span className="relative inline-flex">
                <Input
                  id={`points-${inputIdSuffix}`}
                  data-grid-focus={`${rowIndex}-${colIndex}`}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max={scoreLimit}
                  step="0.01"
                  required
                  placeholder="—"
                  value={points}
                  onKeyDown={handleCellKeyDown}
                  onChange={(event) =>
                    updateDraft({ points: event.target.value })
                  }
                  disabled={!canSave}
                  readOnly={locked}
                  aria-invalid={isInvalid}
                  aria-describedby={`points-help-${inputIdSuffix}`}
                  className="tabular-mono h-7 w-[72px] [appearance:textfield] px-2 text-right text-xs [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <ScoreBar
                  value={percent}
                  className="absolute inset-x-1.5 bottom-0.5 h-[3px]"
                />
              </span>
              <span id={`points-help-${inputIdSuffix}`} className="sr-only">
                Enter 0 for a recorded zero (0 / {scoreLimit}). Missing is never
                converted to zero.
              </span>
            </>
          )}

          <FieldLabel htmlFor={`state-${inputIdSuffix}`} className="sr-only">
            Grade state for {studentName} ({assessment.title})
          </FieldLabel>
          <NativeSelect
            id={`state-${inputIdSuffix}`}
            data-grid-focus={
              state === 'scored' ? undefined : `${rowIndex}-${colIndex}`
            }
            value={state}
            onKeyDown={handleCellKeyDown}
            onChange={(event) => changeState(event.target.value as GradeState)}
            disabled={!canSave}
            aria-disabled={locked || undefined}
            aria-invalid={isInvalid}
            className="h-7 w-[96px] shrink-0 px-2 text-xs"
          >
            {GRADE_STATES.map((item) => (
              <NativeSelectOption key={item.value} value={item.value}>
                {item.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>

          {reasonRequired && (
            <>
              <FieldLabel
                htmlFor={`reason-${inputIdSuffix}`}
                className="sr-only"
              >
                {grade
                  ? `Correction reason for ${studentName}`
                  : `Reason for entering a released grade for ${studentName}`}
              </FieldLabel>
              <Input
                id={`reason-${inputIdSuffix}`}
                value={reason}
                placeholder="Reason…"
                title="Correction reason required because batch is released"
                onKeyDown={handleCellKeyDown}
                onChange={(event) =>
                  updateDraft({ reason: event.target.value })
                }
                maxLength={255}
                required
                disabled={!canSave}
                readOnly={locked}
                aria-invalid={isInvalid}
                className="h-7 w-28 text-xs"
              />
            </>
          )}

          {stale && (
            <Badge variant="destructive" className="shrink-0">
              Conflict
            </Badge>
          )}
          {!stale && statusPill?.state && (
            <RecordStateBadge
              state={statusPill.state}
              label={statusPill.label}
              className="shrink-0"
            />
          )}
          {!stale && statusPill && !statusPill.state && (
            <Badge variant={statusPill.variant} className="shrink-0">
              {statusPill.label}
            </Badge>
          )}

          <div className="flex shrink-0 items-center gap-1">
            {dirty && (
              <>
                <Button
                  type="submit"
                  size="icon-xs"
                  variant="default"
                  disabled={!canSave || locked || stale}
                  aria-label={
                    grade
                      ? `Save correction for ${studentName}`
                      : `Save grade for ${studentName}`
                  }
                  title={grade ? 'Save correction' : 'Save grade'}
                >
                  <CheckIcon className="size-3" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  onClick={discard}
                  disabled={locked}
                  aria-label={`Reset draft for ${studentName}`}
                  title="Reset draft"
                >
                  <RotateCcwIcon className="size-3" aria-hidden="true" />
                </Button>
              </>
            )}
            {grade && (
              <GradeHistoryDrawer
                gradeId={grade.id}
                studentName={studentName}
                assessmentTitle={assessment.title}
                batchName={grade.batch_name}
                version={grade.version}
                open={historyOpen}
                onOpenChange={setHistoryOpen}
              />
            )}
          </div>
        </div>

        {cellError && (
          <p
            id={`error-${inputIdSuffix}`}
            role="alert"
            className="max-w-60 text-[11px] font-medium whitespace-normal text-destructive"
          >
            {cellError}
          </p>
        )}

        {stale && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-destructive"
          >
            <span className="basis-full">
              Changed by someone else. Saved now:{' '}
              {!grade
                ? 'not entered'
                : grade.state === 'scored'
                  ? `${grade.points_earned} / ${grade.points_possible}`
                  : stateLabel(grade.state)}
            </span>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={locked}
              onClick={() => {
                save.reset();
                onKeepDraft(cellKey);
              }}
            >
              Keep mine
            </Button>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={locked}
              onClick={() => {
                discard();
                onResolveConflict();
              }}
            >
              Use saved
            </Button>
          </div>
        )}

        {save.isError && !cellError && !stale && (
          <p role="alert" className="text-[11px] text-destructive">
            {save.error instanceof ApiError && save.error.kind === 'conflict'
              ? 'Modified concurrently — refresh grades.'
              : errorMessage(save.error)}
          </p>
        )}
      </form>
    </DataTableCell>
  );
});
