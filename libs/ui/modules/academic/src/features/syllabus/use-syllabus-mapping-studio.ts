'use client';

import {
  useCallback,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getProgramOutcomeSets,
  getSyllabusMappingValidation,
  replaceAssessmentLOMappings,
  replaceLOPOMappings,
  type Syllabus,
} from './api';
import {
  buildALoBaseline,
  buildLoPoBaseline,
  computeLiveMappingDiagnostics,
  getNextMatrixCellCoord,
  isALoCellDirty,
  isLoPoCellDirty,
  isVersionConflictError,
} from './syllabus-validation';

interface UseSyllabusMappingStudioParams {
  version: Syllabus;
  canDraft: boolean;
  programId?: string;
  activePoSetVersion?: number | null;
  initialALoOverrides?: Record<string, string>;
  initialLoPoOverrides?: Record<string, string>;
  onSaved: () => void;
}

/**
 * Custom hook encapsulating curriculum mapping queries, draft cell state,
 * live A->LO / LO->PO diagnostics, arrow-key matrix navigation, and optimistic conflict saves.
 */
export function useSyllabusMappingStudio({
  version,
  canDraft,
  programId,
  activePoSetVersion,
  initialALoOverrides,
  initialLoPoOverrides,
  onSaved,
}: UseSyllabusMappingStudioParams) {
  const queryClient = useQueryClient();
  const valKey = useMemo(
    () => [
      'academic',
      'syllabus-mapping-validation',
      version.id,
      version.mapping_revision ?? 1,
    ],
    [version.id, version.mapping_revision],
  );
  const validationQuery = useQuery({
    queryKey: valKey,
    queryFn: ({ signal }) => getSyllabusMappingValidation(version.id, signal),
  });
  const poSetsQuery = useQuery({
    queryKey: ['academic', 'po-sets', programId],
    queryFn: ({ signal }) => getProgramOutcomeSets(programId ?? '', signal),
    enabled: Boolean(programId) && activePoSetVersion === undefined,
  });

  const [aLoOverridesBySyllabus, setALoOverridesBySyllabus] = useState<
    Record<string, Record<string, string>>
  >(() => (initialALoOverrides ? { [version.id]: initialALoOverrides } : {}));
  const [loPoOverridesBySyllabus, setLoPoOverridesBySyllabus] = useState<
    Record<string, Record<string, string>>
  >(() => (initialLoPoOverrides ? { [version.id]: initialLoPoOverrides } : {}));

  const aLoBaseline = useMemo(() => buildALoBaseline(version), [version]);
  const loPoBaseline = useMemo(() => buildLoPoBaseline(version), [version]);
  const aLoOverrides = aLoOverridesBySyllabus[version.id] ?? {};
  const loPoOverrides = loPoOverridesBySyllabus[version.id] ?? {};

  const report = validationQuery.data;
  const programOutcomes = useMemo(
    () =>
      (report?.po_statuses ?? []).map((po) => ({
        id: po.program_outcome_id,
        code: po.code,
      })),
    [report?.po_statuses],
  );

  const { aLoDraft, dirtyALoCount } = useMemo(() => {
    const draft: Record<string, string> = {};
    let dirty = 0;
    for (const assessment of version.assessments) {
      for (const lo of version.learning_outcomes) {
        const key = `${assessment.id}:${lo.id}`;
        const baseVal = aLoBaseline[key] ?? '';
        const val = key in aLoOverrides ? aLoOverrides[key] : baseVal;
        draft[key] = val;
        if (isALoCellDirty(val, baseVal)) dirty += 1;
      }
    }
    return { aLoDraft: draft, dirtyALoCount: dirty };
  }, [
    version.assessments,
    version.learning_outcomes,
    aLoBaseline,
    aLoOverrides,
  ]);

  const { loPoDraft, dirtyLoPoCount } = useMemo(() => {
    const draft: Record<string, string> = {};
    let dirty = 0;
    for (const lo of version.learning_outcomes) {
      for (const po of programOutcomes) {
        const key = `${lo.id}:${po.id}`;
        const baseVal = loPoBaseline[key] ?? '';
        const val = key in loPoOverrides ? loPoOverrides[key] : baseVal;
        draft[key] = val;
        if (isLoPoCellDirty(val, baseVal)) dirty += 1;
      }
    }
    return { loPoDraft: draft, dirtyLoPoCount: dirty };
  }, [version.learning_outcomes, programOutcomes, loPoBaseline, loPoOverrides]);

  const resolvedActivePoSetVersion =
    activePoSetVersion !== undefined
      ? activePoSetVersion
      : poSetsQuery.data?.find((item) => item.active)?.version;

  const liveDiagnostics = useMemo(
    () =>
      computeLiveMappingDiagnostics({
        version,
        programOutcomes,
        aLoDraft,
        loPoDraft,
        activePoSetVersion: resolvedActivePoSetVersion,
      }),
    [version, programOutcomes, aLoDraft, loPoDraft, resolvedActivePoSetVersion],
  );

  const aLoMutation = useMutation({
    mutationFn: (
      mappings: Array<{
        assessment: string;
        learning_outcome: string;
        weight: string;
      }>,
    ) =>
      replaceAssessmentLOMappings(
        version.id,
        version.mapping_revision ?? 1,
        mappings,
      ),
    onSuccess: async () => {
      setALoOverridesBySyllabus((prev) => {
        const next = { ...prev };
        delete next[version.id];
        return next;
      });
      await queryClient.invalidateQueries({ queryKey: valKey });
      onSaved();
    },
  });

  const loPoMutation = useMutation({
    mutationFn: (
      mappings: Array<{
        learning_outcome: string;
        program_outcome: string;
        weight: number;
      }>,
    ) =>
      replaceLOPOMappings(version.id, version.mapping_revision ?? 1, mappings),
    onSuccess: async () => {
      setLoPoOverridesBySyllabus((prev) => {
        const next = { ...prev };
        delete next[version.id];
        return next;
      });
      await queryClient.invalidateQueries({ queryKey: valKey });
      onSaved();
    },
  });

  const editable = canDraft && version.status === 'draft';
  const hasConflict =
    (aLoMutation.isError && isVersionConflictError(aLoMutation.error)) ||
    (loPoMutation.isError && isVersionConflictError(loPoMutation.error));
  const isSaving = aLoMutation.isPending || loPoMutation.isPending;
  const totalDirtyCount = dirtyALoCount + dirtyLoPoCount;

  const versionStateLabel =
    version.status === 'draft'
      ? canDraft
        ? 'Draft (editable)'
        : 'Draft (read-only)'
      : version.status === 'approved'
        ? 'Approved (locked / read-only)'
        : 'Retired (read-only)';

  const syncStateLabel = hasConflict
    ? 'Version conflict (409)'
    : isSaving
      ? 'Saving…'
      : totalDirtyCount > 0
        ? 'Unsaved changes'
        : `Saved (Revision v${version.mapping_revision ?? 1})`;

  const loDiagMap = useMemo(
    () => new Map(liveDiagnostics.loDiagnostics.map((item) => [item.id, item])),
    [liveDiagnostics.loDiagnostics],
  );
  const poDiagMap = useMemo(
    () => new Map(liveDiagnostics.poDiagnostics.map((item) => [item.id, item])),
    [liveDiagnostics.poDiagnostics],
  );

  const updateALoCell = useCallback(
    (cellKey: string, value: string) => {
      setALoOverridesBySyllabus((prev) => ({
        ...prev,
        [version.id]: {
          ...(prev[version.id] ?? {}),
          [cellKey]: value,
        },
      }));
    },
    [version.id],
  );

  const updateLoPoCell = useCallback(
    (cellKey: string, value: string) => {
      setLoPoOverridesBySyllabus((prev) => ({
        ...prev,
        [version.id]: {
          ...(prev[version.id] ?? {}),
          [cellKey]: value,
        },
      }));
    },
    [version.id],
  );

  const discardALoDraft = useCallback(() => {
    setALoOverridesBySyllabus((prev) => {
      const next = { ...prev };
      delete next[version.id];
      return next;
    });
    aLoMutation.reset();
  }, [version.id, aLoMutation]);

  const discardLoPoDraft = useCallback(() => {
    setLoPoOverridesBySyllabus((prev) => {
      const next = { ...prev };
      delete next[version.id];
      return next;
    });
    loPoMutation.reset();
  }, [version.id, loPoMutation]);

  const handleRefreshAfterConflict = useCallback(() => {
    aLoMutation.reset();
    loPoMutation.reset();
    void queryClient.invalidateQueries({ queryKey: valKey });
    onSaved();
  }, [aLoMutation, loPoMutation, queryClient, valKey, onSaved]);

  const handleMatrixKeyDown = useCallback(
    (
      event: KeyboardEvent<HTMLInputElement>,
      prefix: 'alo' | 'lopo',
      rowIndex: number,
      colIndex: number,
      rowCount: number,
      colCount: number,
    ) => {
      const { key } = event;
      if (
        key !== 'ArrowUp' &&
        key !== 'ArrowDown' &&
        key !== 'ArrowLeft' &&
        key !== 'ArrowRight'
      ) {
        return;
      }
      const input = event.currentTarget;
      if (
        !event.altKey &&
        !event.ctrlKey &&
        key === 'ArrowLeft' &&
        input.selectionStart !== null &&
        input.selectionStart > 0
      ) {
        return;
      }
      if (
        !event.altKey &&
        !event.ctrlKey &&
        key === 'ArrowRight' &&
        input.selectionEnd !== null &&
        input.selectionEnd < input.value.length
      ) {
        return;
      }
      const next = getNextMatrixCellCoord(
        rowIndex,
        colIndex,
        rowCount,
        colCount,
        key,
      );
      if (!next) return;
      event.preventDefault();
      const target = input
        .closest('table')
        ?.querySelector<HTMLElement>(
          `[data-matrix-cell="${prefix}-${next.rowIndex}-${next.colIndex}"]`,
        );
      target?.focus();
    },
    [],
  );

  const submitALo = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!editable || !liveDiagnostics.aLoValidation.valid) return;
      aLoMutation.mutate(liveDiagnostics.aLoValidation.payload);
    },
    [editable, liveDiagnostics.aLoValidation, aLoMutation],
  );

  const saveALo = useCallback(() => {
    if (!editable || !liveDiagnostics.aLoValidation.valid) return;
    aLoMutation.mutate(liveDiagnostics.aLoValidation.payload);
  }, [editable, liveDiagnostics.aLoValidation, aLoMutation]);

  const submitLoPo = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!editable || !liveDiagnostics.loPoValidation.valid) return;
      loPoMutation.mutate(liveDiagnostics.loPoValidation.payload);
    },
    [editable, liveDiagnostics.loPoValidation, loPoMutation],
  );

  const saveLoPo = useCallback(() => {
    if (!editable || !liveDiagnostics.loPoValidation.valid) return;
    loPoMutation.mutate(liveDiagnostics.loPoValidation.payload);
  }, [editable, liveDiagnostics.loPoValidation, loPoMutation]);

  return {
    validationQuery,
    report,
    programOutcomes,
    aLoDraft,
    dirtyALoCount,
    loPoDraft,
    dirtyLoPoCount,
    liveDiagnostics,
    loDiagMap,
    poDiagMap,
    aLoMutation,
    loPoMutation,
    editable,
    hasConflict,
    totalDirtyCount,
    versionStateLabel,
    syncStateLabel,
    updateALoCell,
    updateLoPoCell,
    discardALoDraft,
    discardLoPoDraft,
    handleRefreshAfterConflict,
    handleMatrixKeyDown,
    submitALo,
    submitLoPo,
    saveALo,
    saveLoPo,
  };
}
