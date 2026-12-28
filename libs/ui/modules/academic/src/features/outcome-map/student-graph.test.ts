import { expect, it } from 'vitest';
import { buildStudentGraph, type StudentMapLo } from './student-graph';

const lo = (code: string, points: string | null): StudentMapLo => ({
  lo_code: code,
  weight: '2',
  value: '86.04761',
  assessment_contributions: [
    {
      assessment_code: 'Midterm',
      weight: '60',
      points_earned: points,
      points_possible: points && '100',
      grade_state: 'absent',
    },
  ],
});
const base = { code: 'PO1', label: 'Maths', value: 85, displayValue: '85.0' };

it('shares one assessment node between learning outcomes of a course', () => {
  const { graph, scores } = buildStudentGraph(
    {
      ...base,
      learningOutcomes: [],
      courses: [
        {
          course_code: 'CSE311',
          offering_id: 'o1',
          lo_contributions: [lo('LO1', '90'), lo('LO2', '90')],
        },
      ],
    },
    null,
  );
  expect(graph.nodes.map((n) => n.kind).sort()).toEqual([
    'assessment',
    'lo',
    'lo',
    'po',
  ]);
  expect(graph.edges).toHaveLength(4);
  expect(scores.get('o1:a:Midterm')).toBe('Your grade: 90 / 100');
  expect(scores.get('o1:lo:LO1')).toBe('Your score: 86.05');
});

it('handles offering publications and grades without points', () => {
  const { graph, scores } = buildStudentGraph(
    { ...base, courses: [], learningOutcomes: [lo('LO1', null)] },
    'CSE311 · 01',
  );
  expect(graph.nodes.find((n) => n.kind === 'lo')?.course).toBe('CSE311 · 01');
  expect(scores.get('offering:a:Midterm')).toBe('Grade: absent');
});
