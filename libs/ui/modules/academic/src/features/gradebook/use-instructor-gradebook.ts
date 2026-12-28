'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@outcometrik/api';
import { useRoleAccess } from '../role-access';
import { getInstructorWorkspace } from '../workspace/api';
import {
  correctGrade,
  createGrade,
  createGradeBatch,
  getApprovedAssessments,
  getGradeBatches,
  getGrades,
  releaseGradeBatch,
  saveGradesBulk,
  type GradeBulkItemWrite,
  type GradeCorrection,
  type GradeWrite,
} from './api';
import type { SaveCellInput } from './grade-matrix-cell';
import {
  isDraftDirty,
  isDraftStale,
  makeIdempotencyKey,
  paginateRoster,
  sortRosterDeterministically,
  validateGradeDraft,
  type GradeDraft,
} from './gradebook-math';
import { publicationsQueryKey } from './stale-publications-notice';

/**
 * Custom hook encapsulating instructor gradebook queries, roster filtering/pagination,
 * cell draft validation, optimistic concurrency conflict handling, and batch/bulk mutations.
 */
export function useInstructorGradebook(defaultOfferingId = '') {
  const { session, allowed } = useRoleAccess('instructor');
  const queryClient = useQueryClient();
  const workspace = useQuery({
    queryKey: ['academic', 'instructor'],
    queryFn: ({ signal }) => getInstructorWorkspace(signal),
    enabled: allowed,
  });

  const [selectedOffering, setSelectedOffering] = useState(defaultOfferingId);
  const offerings = useMemo(
    () => workspace.data?.offerings ?? [],
    [workspace.data?.offerings],
  );
  const offeringId = offerings.some((item) => item.id === selectedOffering)
    ? selectedOffering
    : (offerings[0]?.id ?? '');

  const board = useQuery({
    queryKey: ['academic', 'gradebook', offeringId],
    queryFn: async ({ signal }) => {
      const [assessments, batches, grades] = await Promise.all([
        getApprovedAssessments(offeringId, signal),
        getGradeBatches(offeringId, signal),
        getGrades(offeringId, signal),
      ]);
      return { assessments, batches, grades };
    },
    enabled: allowed && Boolean(offeringId),
  });

  const [assessmentChoice, setAssessmentChoice] = useState('__all__');
  const [batchChoice, setBatchChoice] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState<
    'all' | 'graded' | 'needs-grade'
  >('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [drafts, setDrafts] = useState<Record<string, GradeDraft>>({});
  const [cellErrors, setCellErrors] = useState<Record<string, string>>({});
  const [gradeSaveMessage, setGradeSaveMessage] = useState('');
  const [conflictAlertMessage, setConflictAlertMessage] = useState('');
  const [savingCellKeys, setSavingCellKeys] = useState<string[]>([]);

  const active = board.data;
  const assessments = useMemo(
    () => active?.assessments ?? [],
    [active?.assessments],
  );
  const batches = useMemo(() => active?.batches ?? [], [active?.batches]);

  const visibleAssessments = useMemo(
    () =>
      assessmentChoice === '__all__' ||
      !assessments.some((item) => item.id === assessmentChoice)
        ? assessments
        : assessments.filter((item) => item.id === assessmentChoice),
    [assessments, assessmentChoice],
  );

  const selectedBatch =
    batches.find((item) => item.id === batchChoice) ?? batches[0];
  const selectedOfferingData = offerings.find((item) => item.id === offeringId);
  const sortedRoster = useMemo(
    () => sortRosterDeterministically(selectedOfferingData?.roster ?? []),
    [selectedOfferingData?.roster],
  );

  const gradesByCell = useMemo(
    () =>
      new Map(
        (active?.grades ?? []).map((grade) => [
          `${grade.enrollment}:${grade.assessment}`,
          grade,
        ]),
      ),
    [active?.grades],
  );

  const { gradedCount, needsGradeCount, filteredRoster } = useMemo(() => {
    const isFullyGraded = (enrollmentId: string) =>
      visibleAssessments.length > 0 &&
      visibleAssessments.every((asmt) =>
        gradesByCell.has(`${enrollmentId}:${asmt.id}`),
      );
    const isAnyGraded = (enrollmentId: string) =>
      visibleAssessments.some((asmt) =>
        gradesByCell.has(`${enrollmentId}:${asmt.id}`),
      );

    let graded = 0;
    let needsGrade = 0;
    const searchNeedle = studentSearch.trim().toLocaleLowerCase();
    const filtered = sortedRoster.filter((student) => {
      if (isAnyGraded(student.enrollment_id)) graded += 1;
      if (
        student.status === 'enrolled' &&
        !isFullyGraded(student.enrollment_id)
      ) {
        needsGrade += 1;
      }
      if (!student.name.toLocaleLowerCase().includes(searchNeedle)) {
        return false;
      }
      if (gradeFilter === 'graded') return isAnyGraded(student.enrollment_id);
      if (gradeFilter === 'needs-grade') {
        return (
          student.status === 'enrolled' && !isFullyGraded(student.enrollment_id)
        );
      }
      return true;
    });

    return {
      gradedCount: graded,
      needsGradeCount: needsGrade,
      filteredRoster: filtered,
    };
  }, [
    sortedRoster,
    visibleAssessments,
    gradesByCell,
    studentSearch,
    gradeFilter,
  ]);

  const pagination = useMemo(
    () => paginateRoster(filteredRoster, page, pageSize),
    [filteredRoster, page, pageSize],
  );

  const boardKey = useMemo(
    () => ['academic', 'gradebook', offeringId] as const,
    [offeringId],
  );
  const workspaceKey = useMemo(() => ['academic', 'instructor'] as const, []);

  const dirtyCellKeys = useMemo(
    () =>
      Object.keys(drafts).filter((key) =>
        isDraftDirty(drafts[key], gradesByCell.get(key)),
      ),
    [drafts, gradesByCell],
  );

  const conflictCellKeys = useMemo(
    () =>
      dirtyCellKeys.filter((key) =>
        isDraftStale(drafts[key], gradesByCell.get(key)),
      ),
    [dirtyCellKeys, drafts, gradesByCell],
  );

  const hasUnsavedChanges = dirtyCellKeys.length > 0;
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedChanges]);

  const setCellDraft = useCallback(
    (cellKey: string, nextDraft: GradeDraft) => {
      const grade = gradesByCell.get(cellKey);
      setDrafts((prev) => {
        const previous = prev[cellKey];
        // Keep the original base while the edit is pending, so a later refetch
        // cannot silently move it onto someone else's newer version.
        const baseVersion =
          previous && isDraftDirty(previous, grade)
            ? previous.baseVersion
            : (grade?.version ?? 0);
        return { ...prev, [cellKey]: { ...nextDraft, baseVersion } };
      });
      setCellErrors((prev) => {
        if (!(cellKey in prev)) return prev;
        const copy = { ...prev };
        delete copy[cellKey];
        return copy;
      });
    },
    [gradesByCell],
  );

  /** Resolve a conflict in favour of the draft; it still has to be saved. */
  const keepCellDraft = useCallback(
    (cellKey: string) => {
      const baseVersion = gradesByCell.get(cellKey)?.version ?? 0;
      setDrafts((prev) =>
        prev[cellKey]
          ? { ...prev, [cellKey]: { ...prev[cellKey], baseVersion } }
          : prev,
      );
      setConflictAlertMessage('');
      setGradeSaveMessage('');
    },
    [gradesByCell],
  );

  const discardCellDraft = useCallback((cellKey: string) => {
    setDrafts((prev) => {
      if (!(cellKey in prev)) return prev;
      const copy = { ...prev };
      delete copy[cellKey];
      return copy;
    });
    setCellErrors((prev) => {
      if (!(cellKey in prev)) return prev;
      const copy = { ...prev };
      delete copy[cellKey];
      return copy;
    });
  }, []);

  const discardAllDrafts = useCallback(() => {
    setDrafts({});
    setCellErrors({});
  }, []);

const refreshBoard = useCallback(async () => {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: boardKey }),
    queryClient.invalidateQueries({ queryKey: workspaceKey }),
    queryClient.invalidateQueries({
      queryKey: publicationsQueryKey(offeringId),
    }),
    queryClient.invalidateQueries({
      queryKey: ['academic', 'grade-history'],
    }),
  ]);
}, [queryClient, boardKey, workspaceKey, offeringId]);

const refreshLatestGrades = useCallback(async () => {
  setConflictAlertMessage('');
  setGradeSaveMessage('Refreshed latest grades from server.');
  await refreshBoard();
}, [refreshBoard]);

  const selectOffering = useCallback(
    (nextOfferingId: string) => {
      if (
        hasUnsavedChanges &&
        !window.confirm('Discard unsaved grades and switch course?')
      ) {
        return;
      }
      setGradeSaveMessage('');
      setConflictAlertMessage('');
      setDrafts({});
      setCellErrors({});
      setPage(1);
      setSelectedOffering(nextOfferingId);
    },
    [hasUnsavedChanges],
  );

  const selectAssessment = useCallback((nextChoice: string) => {
    setGradeSaveMessage('');
    setAssessmentChoice(nextChoice);
  }, []);

  const saveGrade = useMutation({
    mutationFn: async (input: SaveCellInput) => {
      const scoreLimit =
        input.grade?.points_possible ?? input.assessment.points_possible;
      const batchIsReleased = Boolean(input.batch?.released_at);
      const correctionIsReleased =
        input.grade?.batch === input.batch?.id && batchIsReleased;
      const reasonRequired = Boolean(
        input.grade ? correctionIsReleased : batchIsReleased,
      );
      const check = validateGradeDraft({
        draft: input.draft,
        scoreLimit,
        reasonRequired,
      });
      if (!check.valid) {
        setCellErrors((prev) => ({
          ...prev,
          [input.cellKey]: check.error ?? 'Invalid grade value.',
        }));
        throw new Error(check.error ?? 'Invalid grade value.');
      }

      const points =
        input.draft.state === 'scored' ? input.draft.points.trim() : null;
      if (input.grade) {
        const body: GradeCorrection = {
          expected_version: input.draft.baseVersion ?? input.grade.version,
          state: input.draft.state,
          points_earned: points,
          reason: input.draft.reason.trim(),
        };
        return correctGrade(input.grade.id, body);
      }
      const body: GradeWrite = {
        enrollment: input.enrollmentId,
        assessment: input.assessment.id,
        batch: input.batch?.id ?? '',
        state: input.draft.state,
        points_earned: points,
        reason: input.draft.reason.trim(),
      };
      return createGrade(body);
    },
    onMutate: (input) => {
      setSavingCellKeys((prev) => [...prev, input.cellKey]);
      setGradeSaveMessage('');
      setConflictAlertMessage('');
    },
    onSettled: (_, __, input) => {
      setSavingCellKeys((prev) => prev.filter((key) => key !== input.cellKey));
    },
    onSuccess: async (_, input) => {
      const action = input.grade ? 'Grade correction saved' : 'Grade saved';
      setGradeSaveMessage(
        `${action} for ${input.studentName} (${input.assessment.title}).`,
      );
      // Refetch first so the cell never flashes the old grade.
      await refreshBoard();
      discardCellDraft(input.cellKey);
    },
    onError: (error, input) => {
      if (error instanceof ApiError && error.kind === 'conflict') {
        const msg = `${input.studentName}'s grade for ${input.assessment.title} changed while you were editing it (HTTP 409 Conflict). Review the marked cell before saving again.`;
        setConflictAlertMessage(msg);
        void queryClient.invalidateQueries({ queryKey: boardKey });
      }
    },
  });

  const handleSaveCell = useCallback(
    (params: SaveCellInput) => saveGrade.mutateAsync(params),
    [saveGrade],
  );

  const bulkSaveMutation = useMutation({
    mutationFn: async () => {
      if (!dirtyCellKeys.length || !selectedBatch) {
        return null;
      }
      if (conflictCellKeys.length > 0) {
        throw new Error('Resolve the conflicting cells before saving all.');
      }
      const nextErrors: Record<string, string> = {};
      const items: GradeBulkItemWrite[] = [];

      for (const cellKey of dirtyCellKeys) {
        const [enrollmentId, assessmentId] = cellKey.split(':');
        const asmt = assessments.find((a) => a.id === assessmentId);
        const student = sortedRoster.find(
          (s) => s.enrollment_id === enrollmentId,
        );
        if (!asmt || !student || student.status !== 'enrolled') continue;

        const existing = gradesByCell.get(cellKey);
        const draft = drafts[cellKey];
        if (!draft) continue;

        const targetBatch = existing
          ? batches.find((b) => b.id === existing.batch)
          : selectedBatch;
        const scoreLimit = existing?.points_possible ?? asmt.points_possible;
        const batchIsReleased = Boolean(targetBatch?.released_at);
        const correctionIsReleased =
          existing?.batch === targetBatch?.id && batchIsReleased;
        const reasonRequired = Boolean(
          existing ? correctionIsReleased : batchIsReleased,
        );

        const check = validateGradeDraft({
          draft,
          scoreLimit,
          reasonRequired,
        });
        if (!check.valid) {
          nextErrors[cellKey] =
            `${student.name} (${asmt.title}): ${check.error ?? 'Invalid grade.'}`;
          continue;
        }

        items.push({
          enrollment: enrollmentId,
          assessment: assessmentId,
          batch: existing?.batch ?? selectedBatch.id,
          state: draft.state,
          points_earned: draft.state === 'scored' ? draft.points.trim() : null,
          reason: draft.reason.trim(),
          ...(existing
            ? { expected_version: draft.baseVersion ?? existing.version }
            : {}),
        });
      }

      if (Object.keys(nextErrors).length > 0) {
        setCellErrors((prev) => ({ ...prev, ...nextErrors }));
        throw new Error(
          'Fix validation errors in highlighted cells before bulk saving.',
        );
      }

      return saveGradesBulk({
        offering: offeringId,
        expected_input_revision: selectedOfferingData?.input_revision,
        idempotency_key: makeIdempotencyKey(offeringId),
        items,
      });
    },
    onMutate: () => {
      setGradeSaveMessage('');
      setConflictAlertMessage('');
    },
    onSuccess: async (result) => {
      if (!result) return;
      setGradeSaveMessage(
        `Saved ${result.grades.length} grade change${result.grades.length === 1 ? '' : 's'} (revision v${result.input_revision}).`,
      );
      await refreshBoard();
      discardAllDrafts();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.kind === 'conflict') {
        const msg =
          'Gradebook revision conflict (HTTP 409): one or more grades were modified concurrently. Refresh latest grades and retry your changes.';
        setConflictAlertMessage(msg);
        // Pull the newer versions so each conflicting cell gets marked.
        void refreshBoard();
      }
    },
  });

  const addBatch = useMutation({
    mutationFn: (name: string) => createGradeBatch(offeringId, name),
    onSuccess: async (created) => {
      setBatchChoice(created.id);
      await queryClient.invalidateQueries({ queryKey: boardKey });
    },
  });

  const release = useMutation({
    mutationFn: (batchId: string) => releaseGradeBatch(batchId),
    onSuccess: async () => {
      await refreshBoard();
    },
  });

  const handleCreateBatch = useCallback(
    (name: string) => addBatch.mutateAsync(name),
    [addBatch],
  );
  const handleReleaseBatch = useCallback(
    (batchId: string) => release.mutateAsync(batchId),
    [release],
  );

  // A single-cell save locks only its own cell, so entry can carry on.
  const cellsLocked = bulkSaveMutation.isPending || release.isPending;
  const writesPending =
    cellsLocked || addBatch.isPending || savingCellKeys.length > 0;

  return {
    session,
    allowed,
    workspace,
    offerings,
    offeringId,
    selectedOfferingData,
    board,
    assessments,
    visibleAssessments,
    assessmentChoice,
    batches,
    selectedBatch,
    setBatchChoice,
    sortedRoster,
    filteredRoster,
    pagination,
    pageSize,
    setPage,
    setPageSize,
    studentSearch,
    setStudentSearch,
    gradeFilter,
    setGradeFilter,
    gradesByCell,
    gradedCount,
    needsGradeCount,
    drafts,
    cellErrors,
    dirtyCellKeys,
    conflictCellKeys,
    gradeSaveMessage,
    conflictAlertMessage,
    writesPending,
    cellsLocked,
    selectOffering,
    selectAssessment,
    setCellDraft,
    discardCellDraft,
    keepCellDraft,
    clearConflictAlert: () => setConflictAlertMessage(''),
    discardAllDrafts,
    refreshBoard,
    refreshLatestGrades,
    handleSaveCell,
    bulkSaveMutation,
    addBatch,
    release,
    handleCreateBatch,
    handleReleaseBatch,
  };
}
