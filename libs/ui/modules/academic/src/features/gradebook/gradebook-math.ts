import type { GradeImportDryRunReport, GradeRecord, GradeState } from './api';

export const GRADE_STATES: ReadonlyArray<{ value: GradeState; label: string }> =
  [
    { value: 'scored', label: 'Scored' },
    { value: 'missing', label: 'Absent' },
    { value: 'exempt', label: 'Exempt' },
    { value: 'withdrawn', label: 'Withdrawn' },
    { value: 'incomplete', label: 'Incomplete' },
  ];

export function stateLabel(state: GradeState): string {
  return GRADE_STATES.find((item) => item.value === state)?.label ?? state;
}

export type GradeDraft = {
  state: GradeState;
  points: string;
  reason: string;
  /** Grade version the edit started from; 0 when no grade existed yet. */
  baseVersion?: number;
};

export type CellValidationResult = {
  valid: boolean;
  error: string | null;
};

export function validateGradeDraft({
  draft,
  scoreLimit,
  reasonRequired,
}: {
  draft: GradeDraft;
  scoreLimit: string;
  reasonRequired: boolean;
}): CellValidationResult {
  const limit = Number(scoreLimit);
  if (draft.state === 'scored') {
    const raw = draft.points.trim();
    if (!raw) {
      return {
        valid: false,
        error: `Points earned are required when scored (0 to ${scoreLimit}).`,
      };
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || Number.isNaN(num)) {
      return {
        valid: false,
        error: 'Points earned must be a valid decimal number.',
      };
    }
    if (num < 0 || num > limit) {
      return {
        valid: false,
        error: `Points earned must be between 0 and ${scoreLimit}.`,
      };
    }
  } else if (draft.points.trim() !== '') {
    return {
      valid: false,
      error: 'Points earned must be empty unless the grade state is Scored.',
    };
  }

  if (reasonRequired && !draft.reason.trim()) {
    return {
      valid: false,
      error: 'A reason is required for grades in a released batch.',
    };
  }

  return { valid: true, error: null };
}

export function isDraftDirty(
  draft: GradeDraft | undefined,
  grade: GradeRecord | undefined,
): boolean {
  if (!draft) return false;
  if (!grade) {
    return (
      draft.state !== 'scored' ||
      draft.points.trim() !== '' ||
      draft.reason.trim() !== ''
    );
  }
  const existingPoints = grade.points_earned ?? '';
  if (draft.state !== grade.state) return true;
  if (draft.state === 'scored') {
    if (draft.points.trim() === '') return true;
    return Number(draft.points) !== Number(existingPoints);
  }
  return false;
}

/** An unsaved edit whose grade changed on the server after the edit began. */
export function isDraftStale(
  draft: GradeDraft | undefined,
  grade: GradeRecord | undefined,
): boolean {
  if (draft?.baseVersion === undefined) return false;
  return (
    draft.baseVersion !== (grade?.version ?? 0) && isDraftDirty(draft, grade)
  );
}

export function sortRosterDeterministically<
  T extends { enrollment_id: string; name: string; status: string },
>(roster: readonly T[]): T[] {
  return [...roster].sort((a, b) => {
    const byName = a.name.localeCompare(b.name, 'en', {
      sensitivity: 'base',
    });
    if (byName !== 0) return byName;
    return a.enrollment_id.localeCompare(b.enrollment_id);
  });
}

export function paginateRoster<T>(
  rows: readonly T[],
  page: number,
  pageSize: number,
): {
  items: T[];
  currentPage: number;
  totalPages: number;
  totalItems: number;
} {
  const safeSize = Math.max(1, pageSize);
  const totalItems = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * safeSize;
  return {
    items: rows.slice(start, start + safeSize),
    currentPage,
    totalPages,
    totalItems,
  };
}

export function computeNextGridCell(
  rowIndex: number,
  colIndex: number,
  rowCount: number,
  colCount: number,
  key: string,
): { rowIndex: number; colIndex: number } | null {
  if (rowCount <= 0 || colCount <= 0) return null;
  if (key === 'ArrowDown') {
    return {
      rowIndex: Math.min(rowCount - 1, rowIndex + 1),
      colIndex,
    };
  }
  if (key === 'ArrowUp') {
    return {
      rowIndex: Math.max(0, rowIndex - 1),
      colIndex,
    };
  }
  if (key === 'ArrowRight') {
    return {
      rowIndex,
      colIndex: Math.min(colCount - 1, colIndex + 1),
    };
  }
  if (key === 'ArrowLeft') {
    return {
      rowIndex,
      colIndex: Math.max(0, colIndex - 1),
    };
  }
  return null;
}

export function makeIdempotencyKey(offeringId: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `gradebook-${offeringId}-${randomPart}`;
}

export function canApplyCsvImport(
  report: GradeImportDryRunReport | null,
  currentCsvText: string,
  previewedCsvText: string,
): boolean {
  return Boolean(
    report &&
    report.can_apply &&
    report.invalid_rows === 0 &&
    currentCsvText.trim().length > 0 &&
    currentCsvText === previewedCsvText,
  );
}
