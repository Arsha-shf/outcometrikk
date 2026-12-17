import { ApiError } from '@outcometrik/api';
import type { Assessment, Outcome, Syllabus } from './api';

export interface MatrixCellError {
  matrix: 'alo' | 'lopo';
  cellKey: string;
  rowCode: string;
  colCode: string;
  rule: 'INVALID_RANGE';
  message: string;
}

export interface ALoCellValidationResult {
  valid: boolean;
  numericValue: number;
  error: string | null;
}

export interface LoPoCellValidationResult {
  valid: boolean;
  numericValue: number;
  error: string | null;
}

export interface ALoMatrixValidation {
  valid: boolean;
  errors: MatrixCellError[];
  errorByCell: Record<string, MatrixCellError>;
  payload: Array<{
    assessment: string;
    learning_outcome: string;
    weight: string;
  }>;
}

export interface LoPoMatrixValidation {
  valid: boolean;
  errors: MatrixCellError[];
  errorByCell: Record<string, MatrixCellError>;
  payload: Array<{
    learning_outcome: string;
    program_outcome: string;
    weight: number;
  }>;
}

export interface LiveLODiagnostic {
  id: string;
  code: string;
  status: 'MAPPED' | 'UNMAPPED';
  totalAssessmentWeight: number;
  mappedPoCount: number;
  isOrphan: boolean;
}

export interface LivePODiagnostic {
  id: string;
  code: string;
  status: 'ASSESSED' | 'NOT_ASSESSED' | 'UNREACHABLE';
  totalLoWeight: number;
}

export interface TraceabilityAssessmentShare {
  assessmentId: string;
  assessmentCode: string;
  weight: number;
  shareLabel: string;
}

export interface TraceabilityPOLink {
  poId: string;
  poCode: string;
  weight: number;
  poTotalWeight: number;
  poShareLabel: string;
}

export interface TraceabilityPathRow {
  loId: string;
  loCode: string;
  loStatus: 'MAPPED' | 'UNMAPPED';
  isOrphan: boolean;
  totalAssessmentWeight: number;
  assessmentShares: TraceabilityAssessmentShare[];
  poLinks: TraceabilityPOLink[];
}

export interface LiveMappingDiagnostics {
  aLoValidation: ALoMatrixValidation;
  loPoValidation: LoPoMatrixValidation;
  allCellErrors: MatrixCellError[];
  incompatibleVersion: boolean;
  incompatibleVersionMessage: string | null;
  loDiagnostics: LiveLODiagnostic[];
  poDiagnostics: LivePODiagnostic[];
  unmappedLOs: string[];
  orphanedLOs: string[];
  unreachablePOs: string[];
  unassessedPOs: string[];
  traceabilityRows: TraceabilityPathRow[];
}

export function formatWeightNumber(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : value.toFixed(2).replace(/\.?0+$/, '');
}

export function buildALoBaseline(version: Syllabus): Record<string, string> {
  const baseline: Record<string, string> = {};
  for (const mapping of version.assessment_lo_mappings ?? []) {
    if (mapping.is_active && Number(mapping.weight) > 0) {
      baseline[`${mapping.assessment}:${mapping.learning_outcome}`] =
        mapping.weight;
    }
  }
  return baseline;
}

export function buildLoPoBaseline(version: Syllabus): Record<string, string> {
  const baseline: Record<string, string> = {};
  for (const mapping of version.lo_po_mappings ?? []) {
    if (mapping.is_active && mapping.weight >= 1 && mapping.weight <= 5) {
      baseline[`${mapping.learning_outcome}:${mapping.program_outcome}`] =
        String(mapping.weight);
    }
  }
  return baseline;
}

export function isALoCellDirty(
  draftValue: string | undefined,
  baselineValue: string | undefined,
): boolean {
  const rawDraft = (draftValue ?? '').trim();
  const rawBase = (baselineValue ?? '').trim();
  if (rawDraft === rawBase) return false;
  const draftNum = rawDraft === '' ? 0 : Number(rawDraft);
  const baseNum = rawBase === '' ? 0 : Number(rawBase);
  if (
    !Number.isFinite(draftNum) ||
    Number.isNaN(draftNum) ||
    draftNum < 0 ||
    !Number.isFinite(baseNum) ||
    Number.isNaN(baseNum) ||
    baseNum < 0
  ) {
    return true;
  }
  return draftNum !== baseNum;
}

export function isLoPoCellDirty(
  draftValue: string | undefined,
  baselineValue: string | undefined,
): boolean {
  const rawDraft = (draftValue ?? '').trim();
  const rawBase = (baselineValue ?? '').trim();
  if (rawDraft === rawBase) return false;
  const draftValid = rawDraft === '' || /^[0-5]$/.test(rawDraft);
  const baseValid = rawBase === '' || /^[0-5]$/.test(rawBase);
  if (!draftValid || !baseValid) return true;
  const draftNum = rawDraft === '' ? 0 : Number(rawDraft);
  const baseNum = rawBase === '' ? 0 : Number(rawBase);
  return draftNum !== baseNum;
}

export function validateALoCell(
  assessmentCode: string,
  loCode: string,
  rawValue: string,
): ALoCellValidationResult {
  const trimmed = rawValue.trim();
  if (trimmed === '') {
    return { valid: true, numericValue: 0, error: null };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || Number.isNaN(num) || num < 0) {
    return {
      valid: false,
      numericValue: Number.NaN,
      error: `Cell [${assessmentCode} → ${loCode}]: A→LO weight must be a nonnegative number (>= 0).`,
    };
  }
  return { valid: true, numericValue: num, error: null };
}

export function validateLoPoCell(
  loCode: string,
  poCode: string,
  rawValue: string,
): LoPoCellValidationResult {
  const trimmed = rawValue.trim();
  if (trimmed === '') {
    return { valid: true, numericValue: 0, error: null };
  }
  const isWholeNumber = /^\d+$/.test(trimmed);
  const num = isWholeNumber ? Number(trimmed) : Number.NaN;
  if (!isWholeNumber || !Number.isInteger(num) || num < 0 || num > 5) {
    return {
      valid: false,
      numericValue: Number.NaN,
      error: `Cell [${loCode} → ${poCode}]: LO→PO weight must be an integer from 1 to 5 (or 0 for unmapped).`,
    };
  }
  return { valid: true, numericValue: num, error: null };
}

export function validateALoMatrix(
  assessments: readonly Assessment[],
  learningOutcomes: readonly Outcome[],
  draft: Record<string, string>,
): ALoMatrixValidation {
  const errors: MatrixCellError[] = [];
  const errorByCell: Record<string, MatrixCellError> = {};
  const payload: ALoMatrixValidation['payload'] = [];

  for (const assessment of assessments) {
    for (const lo of learningOutcomes) {
      const cellKey = `${assessment.id}:${lo.id}`;
      const raw = draft[cellKey] ?? '';
      const result = validateALoCell(assessment.code, lo.code, raw);
      if (!result.valid && result.error) {
        const err: MatrixCellError = {
          matrix: 'alo',
          cellKey,
          rowCode: assessment.code,
          colCode: lo.code,
          rule: 'INVALID_RANGE',
          message: result.error,
        };
        errors.push(err);
        errorByCell[cellKey] = err;
      } else if (result.numericValue > 0) {
        payload.push({
          assessment: assessment.id,
          learning_outcome: lo.id,
          weight: raw.trim(),
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    errorByCell,
    payload,
  };
}

export function validateLoPoMatrix(
  learningOutcomes: readonly Outcome[],
  programOutcomes: ReadonlyArray<{ id: string; code: string }>,
  draft: Record<string, string>,
): LoPoMatrixValidation {
  const errors: MatrixCellError[] = [];
  const errorByCell: Record<string, MatrixCellError> = {};
  const payload: LoPoMatrixValidation['payload'] = [];

  for (const lo of learningOutcomes) {
    for (const po of programOutcomes) {
      const cellKey = `${lo.id}:${po.id}`;
      const raw = draft[cellKey] ?? '';
      const result = validateLoPoCell(lo.code, po.code, raw);
      if (!result.valid && result.error) {
        const err: MatrixCellError = {
          matrix: 'lopo',
          cellKey,
          rowCode: lo.code,
          colCode: po.code,
          rule: 'INVALID_RANGE',
          message: result.error,
        };
        errors.push(err);
        errorByCell[cellKey] = err;
      } else if (result.numericValue >= 1 && result.numericValue <= 5) {
        payload.push({
          learning_outcome: lo.id,
          program_outcome: po.id,
          weight: result.numericValue,
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    errorByCell,
    payload,
  };
}

export function computeLiveMappingDiagnostics({
  version,
  programOutcomes,
  aLoDraft,
  loPoDraft,
  activePoSetVersion,
}: {
  version: Syllabus;
  programOutcomes: ReadonlyArray<{ id: string; code: string }>;
  aLoDraft: Record<string, string>;
  loPoDraft: Record<string, string>;
  activePoSetVersion?: number | null;
}): LiveMappingDiagnostics {
  const aLoValidation = validateALoMatrix(
    version.assessments,
    version.learning_outcomes,
    aLoDraft,
  );
  const loPoValidation = validateLoPoMatrix(
    version.learning_outcomes,
    programOutcomes,
    loPoDraft,
  );
  const allCellErrors = [...aLoValidation.errors, ...loPoValidation.errors];

  let incompatibleVersion = false;
  let incompatibleVersionMessage: string | null = null;
  if (version.po_set_version === null) {
    incompatibleVersion = true;
    incompatibleVersionMessage =
      'INCOMPATIBLE_VERSION: This syllabus is not bound to any PO-set version. Bind the program’s active PO-set before approval.';
  } else if (
    activePoSetVersion !== undefined &&
    activePoSetVersion !== null &&
    version.po_set_version !== activePoSetVersion
  ) {
    incompatibleVersion = true;
    incompatibleVersionMessage = `INCOMPATIBLE_VERSION: Syllabus is bound to PO-set v${version.po_set_version}, but the program’s active PO-set is v${activePoSetVersion}. Bind the active PO-set before approval.`;
  }

  const activeAssessments = version.assessments.filter((a) => a.is_active);
  const loTotalMap = new Map<string, number>();
  const loSharesMap = new Map<
    string,
    Array<{ assessmentId: string; assessmentCode: string; weight: number }>
  >();

  for (const lo of version.learning_outcomes) {
    let total = 0;
    const shares: Array<{
      assessmentId: string;
      assessmentCode: string;
      weight: number;
    }> = [];
    for (const assessment of activeAssessments) {
      const cellKey = `${assessment.id}:${lo.id}`;
      const res = validateALoCell(
        assessment.code,
        lo.code,
        aLoDraft[cellKey] ?? '',
      );
      if (res.valid && res.numericValue > 0) {
        total += res.numericValue;
        shares.push({
          assessmentId: assessment.id,
          assessmentCode: assessment.code,
          weight: res.numericValue,
        });
      }
    }
    loTotalMap.set(lo.id, total);
    loSharesMap.set(lo.id, shares);
  }

  const loPoLinksByLo = new Map<
    string,
    Array<{ poId: string; poCode: string; weight: number }>
  >();
  const poLinksByPo = new Map<
    string,
    Array<{ loId: string; loCode: string; weight: number }>
  >();
  for (const lo of version.learning_outcomes) {
    loPoLinksByLo.set(lo.id, []);
  }
  for (const po of programOutcomes) {
    poLinksByPo.set(po.id, []);
  }

  for (const lo of version.learning_outcomes) {
    for (const po of programOutcomes) {
      const cellKey = `${lo.id}:${po.id}`;
      const res = validateLoPoCell(lo.code, po.code, loPoDraft[cellKey] ?? '');
      if (res.valid && res.numericValue >= 1 && res.numericValue <= 5) {
        loPoLinksByLo.get(lo.id)?.push({
          poId: po.id,
          poCode: po.code,
          weight: res.numericValue,
        });
        poLinksByPo.get(po.id)?.push({
          loId: lo.id,
          loCode: lo.code,
          weight: res.numericValue,
        });
      }
    }
  }

  const loDiagnostics: LiveLODiagnostic[] = [];
  const loStatusById = new Map<string, 'MAPPED' | 'UNMAPPED'>();
  const unmappedLOs: string[] = [];
  const orphanedLOs: string[] = [];

  for (const lo of version.learning_outcomes) {
    const totalAssessmentWeight = loTotalMap.get(lo.id) ?? 0;
    const status: 'MAPPED' | 'UNMAPPED' =
      totalAssessmentWeight > 0 ? 'MAPPED' : 'UNMAPPED';
    loStatusById.set(lo.id, status);
    const mappedPoCount = loPoLinksByLo.get(lo.id)?.length ?? 0;
    const isOrphan =
      (status === 'MAPPED' && mappedPoCount === 0) ||
      (status === 'UNMAPPED' && mappedPoCount > 0);

    if (status === 'UNMAPPED') {
      unmappedLOs.push(lo.code);
    }
    if (isOrphan) {
      orphanedLOs.push(lo.code);
    }
    loDiagnostics.push({
      id: lo.id,
      code: lo.code,
      status,
      totalAssessmentWeight,
      mappedPoCount,
      isOrphan,
    });
  }

  const poDiagnostics: LivePODiagnostic[] = [];
  const poTotalWeightById = new Map<string, number>();
  const unreachablePOs: string[] = [];
  const unassessedPOs: string[] = [];

  for (const po of programOutcomes) {
    const links = poLinksByPo.get(po.id) ?? [];
    const reachableLinks = links.filter(
      (link) => loStatusById.get(link.loId) === 'MAPPED',
    );
    const unreachableLinks = links.filter(
      (link) => loStatusById.get(link.loId) !== 'MAPPED',
    );

    if (reachableLinks.length > 0) {
      const totalLoWeight = reachableLinks.reduce(
        (sum, link) => sum + link.weight,
        0,
      );
      poTotalWeightById.set(po.id, totalLoWeight);
      poDiagnostics.push({
        id: po.id,
        code: po.code,
        status: 'ASSESSED',
        totalLoWeight,
      });
    } else if (unreachableLinks.length > 0) {
      poTotalWeightById.set(po.id, 0);
      unreachablePOs.push(po.code);
      poDiagnostics.push({
        id: po.id,
        code: po.code,
        status: 'UNREACHABLE',
        totalLoWeight: 0,
      });
    } else {
      poTotalWeightById.set(po.id, 0);
      unassessedPOs.push(po.code);
      poDiagnostics.push({
        id: po.id,
        code: po.code,
        status: 'NOT_ASSESSED',
        totalLoWeight: 0,
      });
    }
  }

  const traceabilityRows: TraceabilityPathRow[] = loDiagnostics.map(
    (loDiag) => {
      const rawShares = loSharesMap.get(loDiag.id) ?? [];
      const totalW = loDiag.totalAssessmentWeight;
      const assessmentShares: TraceabilityAssessmentShare[] = rawShares.map(
        (share) => {
          const pct =
            totalW > 0 ? ((share.weight / totalW) * 100).toFixed(1) : '0.0';
          return {
            assessmentId: share.assessmentId,
            assessmentCode: share.assessmentCode,
            weight: share.weight,
            shareLabel: `${share.assessmentCode} (${formatWeightNumber(share.weight)}/${formatWeightNumber(totalW)}, ${pct}%)`,
          };
        },
      );

      const rawPoLinks = loPoLinksByLo.get(loDiag.id) ?? [];
      const poLinks: TraceabilityPOLink[] = rawPoLinks.map((link) => {
        const poTotal = poTotalWeightById.get(link.poId) ?? 0;
        const ratioPart =
          poTotal > 0 ? `${link.weight}/${poTotal}` : 'unreachable';
        return {
          poId: link.poId,
          poCode: link.poCode,
          weight: link.weight,
          poTotalWeight: poTotal,
          poShareLabel: `${link.poCode} (weight ${link.weight}, ${ratioPart})`,
        };
      });

      return {
        loId: loDiag.id,
        loCode: loDiag.code,
        loStatus: loDiag.status,
        isOrphan: loDiag.isOrphan,
        totalAssessmentWeight: totalW,
        assessmentShares,
        poLinks,
      };
    },
  );

  return {
    aLoValidation,
    loPoValidation,
    allCellErrors,
    incompatibleVersion,
    incompatibleVersionMessage,
    loDiagnostics,
    poDiagnostics,
    unmappedLOs,
    orphanedLOs,
    unreachablePOs,
    unassessedPOs,
    traceabilityRows,
  };
}

export function getNextMatrixCellCoord(
  rowIndex: number,
  colIndex: number,
  rowCount: number,
  colCount: number,
  key: string,
): { rowIndex: number; colIndex: number } | null {
  if (rowCount <= 0 || colCount <= 0) return null;
  if (key === 'ArrowUp') {
    return { rowIndex: Math.max(0, rowIndex - 1), colIndex };
  }
  if (key === 'ArrowDown') {
    return { rowIndex: Math.min(rowCount - 1, rowIndex + 1), colIndex };
  }
  if (key === 'ArrowLeft') {
    return { rowIndex, colIndex: Math.max(0, colIndex - 1) };
  }
  if (key === 'ArrowRight') {
    return { rowIndex, colIndex: Math.min(colCount - 1, colIndex + 1) };
  }
  return null;
}

export function isVersionConflictError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 409 || error.kind === 'conflict')
  );
}
