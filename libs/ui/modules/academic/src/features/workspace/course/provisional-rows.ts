import type { InstructorOffering } from '../api';
import { isActiveEnrollmentStatus } from './course-data';
import type { ProvisionalScore, ScoreStatus } from './provisional-api';

export type CellTone = 'value' | 'blocked' | 'muted';

export interface ProvisionalCell {
  text: string;
  tone: CellTone;
  note: string | null;
}

export interface ProvisionalRow {
  enrollmentId: string;
  name: string;
  studentNumber: string | null;
  cells: Record<string, ProvisionalCell>;
}

export interface ProvisionalTable {
  loCodes: string[];
  poCodes: string[];
  rows: ProvisionalRow[];
}

const collator = new Intl.Collator('en', { numeric: true });

const STATUS_TEXT: Record<Exclude<ScoreStatus, 'OK'>, [string, CellTone]> = {
  INCOMPLETE: ['Blocked', 'blocked'],
  UNMAPPED: ['Unmapped', 'muted'],
  NOT_ASSESSED: ['— Not assessed', 'muted'],
  ALL_EXEMPT: ['All exempt', 'muted'],
};

/** One table cell, keeping measured zero, blocked, exempt and null distinct. */
export function toCell(score: ProvisionalScore): ProvisionalCell {
  if (score.status === 'OK') {
    const exempt = score.evidence.exemptions
      .map((e) => e.assessment_code ?? e.lo_code)
      .filter((code): code is string => Boolean(code));
    return {
      text: score.display_value ?? score.value ?? '—',
      tone: 'value',
      note:
        exempt.length > 0
          ? `Renormalized without exempt ${exempt.join(', ')}`
          : null,
    };
  }
  const [text, tone] = STATUS_TEXT[score.status];
  const missing = score.evidence.missing;
  return {
    text,
    tone,
    note:
      score.status === 'INCOMPLETE' && missing.length > 0
        ? `Blocked by absent ${missing.join(', ')}`
        : null,
  };
}

/** Per-student LO and course-PO preview for the active roster only. */
export function buildProvisionalTable(
  roster: InstructorOffering['roster'],
  scores: ProvisionalScore[],
): ProvisionalTable {
  const shown = scores.filter(
    (s) => s.level === 'lo' || s.level === 'course_po',
  );
  const codes = (level: ProvisionalScore['level']) =>
    [
      ...new Set(
        shown.filter((s) => s.level === level).map((s) => s.outcome_code),
      ),
    ].sort(collator.compare);
  const byStudent = new Map<number, ProvisionalScore[]>();
  for (const score of shown) {
    const bucket = byStudent.get(score.student);
    if (bucket) bucket.push(score);
    else byStudent.set(score.student, [score]);
  }
  const rows = roster
    .filter(
      (s) => isActiveEnrollmentStatus(s.status) && s.student_id !== undefined,
    )
    .map((student) => {
      const cells: Record<string, ProvisionalCell> = {};
      for (const score of byStudent.get(student.student_id as number) ?? []) {
        cells[`${score.level}:${score.outcome_code}`] = toCell(score);
      }
      return {
        enrollmentId: student.enrollment_id,
        name: student.name,
        studentNumber: student.student_number ?? null,
        cells,
      };
    })
    .sort((a, b) => collator.compare(a.name, b.name));
  const loCodes = codes('lo');
  const poCodes = codes('course_po').filter((code) =>
    rows.some((row) => row.cells[`course_po:${code}`]?.tone === 'value'),
  );
  return { loCodes, poCodes, rows };
}
