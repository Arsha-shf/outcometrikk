import type { MapEdge, MapNode, OutcomeGraph } from './graph';

/**
 * The part of a published student profile the map needs. It is typed by shape so
 * this module does not depend on the reports module; the app connects the two.
 */
export interface StudentMapLo {
  lo_code: string;
  weight: string;
  value: string | null;
  assessment_contributions: readonly {
    assessment_code: string;
    weight: string;
    points_earned: string | null;
    points_possible: string | null;
    grade_state: string;
  }[];
}

export interface StudentMapOutcome {
  code: string;
  label: string;
  value: number | null;
  displayValue: string;
  courses: readonly {
    course_code: string;
    offering_id: string;
    /** The course's 1–5 weight towards this outcome. */
    weight?: string;
    lo_contributions: readonly StudentMapLo[];
  }[];
  learningOutcomes: readonly StudentMapLo[];
}

const short = (raw: string | null) =>
  raw === null ? 'No score' : String(Math.round(Number(raw) * 100) / 100);

/**
 * One program outcome, traced back through the student's own frozen evidence.
 * It reads no syllabus or class data, so it cannot show anyone else's results.
 */
export function buildStudentGraph(
  outcome: StudentMapOutcome,
  offeringLabel: string | null,
) {
  const nodes = new Map<string, MapNode>();
  const edges = new Map<string, MapEdge>();
  const scores = new Map<string, string>();
  const po = outcome.code;

  nodes.set(po, {
    id: po,
    kind: 'po',
    code: po,
    title: outcome.label,
    category: '',
    offeringId: '',
    course: '',
  });
  if (outcome.value !== null)
    scores.set(po, `Your score: ${outcome.displayValue}`);

  const link = (
    source: string,
    target: string,
    label: string,
    strength: number,
  ) =>
    edges.set(`${source}>${target}`, {
      id: `${source}>${target}`,
      source,
      target,
      label,
      strength: Number.isFinite(strength)
        ? Math.min(1, Math.max(0, strength))
        : 0,
    });

  // A course offering publication has no course level, only learning outcomes.
  const courses = outcome.courses.length
    ? outcome.courses
    : [
        {
          course_code: offeringLabel ?? 'This course',
          offering_id: 'offering',
          weight: undefined,
          lo_contributions: outcome.learningOutcomes,
        },
      ];

  for (const course of courses) {
    const shared = {
      category: course.course_code,
      offeringId: course.offering_id,
      course: course.course_code,
    };
    for (const lo of course.lo_contributions) {
      const loId = `${course.offering_id}:lo:${lo.lo_code}`;
      nodes.set(loId, {
        ...shared,
        id: loId,
        kind: 'lo',
        code: lo.lo_code,
        title: '',
      });
      scores.set(loId, `Your score: ${short(lo.value)}`);
      const courseWeight = course.weight
        ? `, course weight ${course.weight}`
        : '';
      link(
        loId,
        po,
        `weight ${lo.weight}${courseWeight}`,
        Number(lo.weight) / 5,
      );
      for (const a of lo.assessment_contributions) {
        const id = `${course.offering_id}:a:${a.assessment_code}`;
        nodes.set(id, {
          ...shared,
          id,
          kind: 'assessment',
          code: a.assessment_code,
          title: '',
        });
        scores.set(
          id,
          a.points_earned !== null && a.points_possible !== null
            ? `Your grade: ${a.points_earned} / ${a.points_possible}`
            : `Grade: ${a.grade_state.replace(/_/g, ' ')}`,
        );
        link(id, loId, `weight ${a.weight}`, Number(a.weight) / 100);
      }
    }
  }

  const graph: OutcomeGraph = {
    nodes: [...nodes.values()],
    edges: [...edges.values()],
  };
  return { graph, scores };
}
