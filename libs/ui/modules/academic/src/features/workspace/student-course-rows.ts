export interface AssessmentLike {
  id: string;
  title: string;
  points_possible: string;
}

export interface ReleasedGradeLike {
  assessment: string;
  assessment_title: string;
  state: string;
  points_earned: string | null;
  points_possible?: string | null;
}

export type AssessmentRowKind = 'scored' | 'pending' | 'state';

export interface AssessmentRow {
  id: string;
  title: string;
  kind: AssessmentRowKind;
  /** "43 / 50", a state label, or "Pending release". */
  result: string;
  /** Normalized 0–100 (ROUND_HALF_UP, 1 decimal) or null. */
  normalized: string | null;
}

type GradeStateLabel = 'missing' | 'exempt' | 'withdrawn' | 'incomplete';

const STATE_LABELS: Record<GradeStateLabel, string> = {
  missing: 'Missing',
  exempt: 'Exempt',
  withdrawn: 'Withdrawn',
  incomplete: 'Incomplete',
};

function parseDecimal(raw: string): { n: bigint; s: number } | null {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(raw.trim());
  if (!match) return null;
  const frac = match[2] ?? '';
  return { n: BigInt(`${match[1]}${frac}`), s: frac.length };
}

/** (earned ÷ possible) × 100, exact integer math, ROUND_HALF_UP to 1 decimal. */
export function normalizedPercent(
  earned: string | null | undefined,
  possible: string | null | undefined,
): string | null {
  if (!earned || !possible) return null;
  const e = parseDecimal(earned);
  const p = parseDecimal(possible);
  if (!e || !p || p.n === 0n) return null;
  const num = e.n * 10n ** BigInt(p.s) * 1000n;
  const den = p.n * 10n ** BigInt(e.s);
  const tenths = (2n * num + den) / (2n * den);
  return `${tenths / 10n}.${tenths % 10n}`;
}

/**
 * The API only returns grades from released batches, so an approved
 * assessment with no grade is, by definition, still pending release.
 * Draft values are never available to render.
 */
export function buildAssessmentRows(
  assessments: readonly AssessmentLike[],
  grades: readonly ReleasedGradeLike[],
): AssessmentRow[] {
  const gradeByAssessment = new Map(grades.map((g) => [g.assessment, g]));
  const rows: AssessmentRow[] = assessments.map((assessment) => {
    const grade = gradeByAssessment.get(assessment.id);
    if (!grade) {
      return {
        id: assessment.id,
        title: assessment.title,
        kind: 'pending',
        result: 'Pending release',
        normalized: null,
      };
    }
    return releasedRow(assessment.id, assessment.title, grade);
  });

  const known = new Set(assessments.map((a) => a.id));
  for (const grade of grades) {
    if (!known.has(grade.assessment)) {
      rows.push(releasedRow(grade.assessment, grade.assessment_title, grade));
    }
  }
  return rows;
}

function releasedRow(
  id: string,
  title: string,
  grade: ReleasedGradeLike,
): AssessmentRow {
  if (grade.state === 'scored' && grade.points_earned !== null) {
    return {
      id,
      title,
      kind: 'scored',
      result: `${grade.points_earned} / ${grade.points_possible ?? '—'}`,
      normalized: normalizedPercent(grade.points_earned, grade.points_possible),
    };
  }
  return {
    id,
    title,
    kind: 'state',
    result: isGradeStateLabel(grade.state)
      ? STATE_LABELS[grade.state]
      : grade.state,
    normalized: null,
  };
}

function isGradeStateLabel(state: string): state is GradeStateLabel {
  return Object.prototype.hasOwnProperty.call(STATE_LABELS, state);
}
