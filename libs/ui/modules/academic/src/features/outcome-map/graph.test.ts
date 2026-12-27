import { describe, expect, it } from 'vitest';
import {
  buildGraph,
  findGaps,
  layoutGraph,
  nodeName,
  tracePath,
  type CourseSource,
} from './graph';

const item = (id: string, order: number) => ({ id, code: id, order });
const source: CourseSource = {
  offeringId: 'o1',
  course: 'CSE101',
  contributions: [],
  programOutcomes: [
    { id: 'po1', code: 'PO1' },
    { id: 'po2', code: 'PO2' },
    { id: 'po3', code: 'PO3' },
  ],
  syllabus: {
    id: 's',
    offering: 'o1',
    version: 1,
    status: 'approved',
    approved_at: null,
    po_set_version: 1,
    learning_outcomes: ['lo1', 'lo2'].map((id, i) => ({
      ...item(id, i),
      description: id,
    })),
    assessments: ['final', 'midterm', 'project'].map((id, i) => ({
      ...item(id, i),
      kind: 'exam',
      is_required: true,
      is_active: true,
      max_points: '100',
    })),
    assessment_lo_mappings: [
      {
        assessment: 'final',
        learning_outcome: 'lo1',
        weight: '40.00',
        is_active: true,
      },
      {
        assessment: 'midterm',
        learning_outcome: 'lo2',
        weight: '50.00',
        is_active: true,
      },
      {
        assessment: 'project',
        learning_outcome: 'lo2',
        weight: '50.00',
        is_active: false,
      },
    ],
    lo_po_mappings: [
      {
        learning_outcome: 'lo1',
        program_outcome: 'po1',
        weight: 3,
        is_active: true,
      },
      {
        learning_outcome: 'lo2',
        program_outcome: 'po2',
        weight: 5,
        is_active: true,
      },
    ],
  },
};

describe('outcome graph', () => {
  const graph = buildGraph([source]);

  it('connects assessment to learning outcome to program outcome with saved weights', () => {
    expect(graph.edges.map((e) => [e.id, e.label])).toEqual([
      ['final>lo1', '40%'],
      ['midterm>lo2', '50%'],
      ['lo1>po1', '3 of 5'],
      ['lo2>po2', '5 of 5'],
    ]);
  });

  it('traces only the chain that reaches the selected outcome', () => {
    expect([...tracePath(graph, 'po1').nodes].sort()).toEqual([
      'final',
      'lo1',
      'po1',
    ]);
    expect([...tracePath(graph, 'midterm').nodes].sort()).toEqual([
      'lo2',
      'midterm',
      'po2',
    ]);
    expect(tracePath(graph, null).nodes.size).toBe(0);
  });

  it('reports inactive or missing links as gaps and places every node', () => {
    expect(
      findGaps(graph)
        .map((n) => n.id)
        .sort(),
    ).toEqual(['po3', 'project']);
    expect(layoutGraph(graph).size).toBe(graph.nodes.length);
  });

  it('shows names, falling back to the code only when there is none', () => {
    expect(nodeName({ code: 'PO3', title: 'System design' })).toBe(
      'System design',
    );
    expect(nodeName({ code: 'PO3', title: '  ' })).toBe('PO3');
  });
});
