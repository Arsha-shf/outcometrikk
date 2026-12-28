import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children?: ReactNode;
    [key: string]: unknown;
  }) => createElement('a', { href, ...rest }, children),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: sampleData,
    isPending: false,
    isError: false,
    error: null,
  }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock('../syllabus/components', () => ({
  SyllabusWorkspace: () => null,
}));

vi.mock('../workspace/roster-import', () => ({
  RosterCsvImportDialog: () => null,
}));

import type { CoordinatorDashboardData } from './api';
import { ActionQueue } from './action-queue';
import { AttainmentChart } from './attainment-chart';
import { describeHealth } from './helpers';
import { CoordinatorCourseDirectory } from './course-directory';

const sampleData: CoordinatorDashboardData = {
  programs: [
    { id: 'p-cse', code: 'CSE', title: 'Computer Engineering' },
    { id: 'p-swe', code: 'SWE', title: 'Software Engineering' },
  ],
  selected_program: 'p-cse',
  terms: [{ id: 't-fall', label: '2026–2027 Fall', is_current: true }],
  selected_term: 't-fall',
  threshold: 60,
  active_po_set_version: 2,
  publication: {
    id: 'pub-1',
    po_set_version: 2,
    published_at: '2026-11-01T10:00:00Z',
    stale: false,
    sample_size: 40,
    population_size: 44,
    coverage: '0.9091',
  },
  outcomes: [
    {
      code: 'PO5',
      label: 'Design experiments',
      mean: '54.2',
      n: 40,
      population_size: 44,
      coverage: '0.9091',
      mapped: true,
      below_target: true,
    },
    {
      code: 'PO10',
      label: 'Lifelong learning',
      mean: null,
      n: 0,
      population_size: 44,
      coverage: '0',
      mapped: false,
      below_target: false,
    },
  ],
  offerings: [
    {
      id: 'off-1',
      course_id: 'c-214',
      label: 'CSE 214-01',
      course_title: 'Algorithms',
      programs: [
        { id: 'p-cse', code: 'CSE', title: 'Computer Engineering' },
        { id: 'p-swe', code: 'SWE', title: 'Software Engineering' },
      ],
      instructors: ['Dr. Ada'],
      enrolled: 32,
      grades: { total: 32, scored: 30, released: 30, unreleased: 0, absent: 2 },
      syllabus_status: 'approved',
      pending_syllabus_id: 'syl-rev-2',
      mapped_pos: [{ code: 'PO5', weight: 3 }],
      po_means: [{ code: 'PO5', mean: '54.2', n: 30 }],
      stale_publication: false,
    },
  ],
  unoffered_courses: [],
  actions: [
    {
      kind: 'absent',
      offering_id: 'off-1',
      offering_label: 'CSE 214-01',
      count: 2,
      syllabus_id: null,
      codes: [],
    },
  ],
};

describe('Coordinator UI components', () => {
  it('renders below-target highlight and Not assessed state without zero-height bar', () => {
    const html = renderToStaticMarkup(
      createElement(AttainmentChart, { data: sampleData }),
    );
    expect(html).toContain('PO5');
    expect(html).toContain('Below target');
    expect(html).toContain('bg-destructive');
    expect(html).toContain('PO10');
    expect(html).toContain('Not assessed');
    expect(html).toContain('PO-Set v2');
  });

  it('does not count unassessed outcomes as on target', () => {
    expect(describeHealth(sampleData)).toBe(
      '1 of 1 assessed outcomes below the target of 60, 1 not assessed. 1 action needs you.',
    );
  });

  it('preserves term parameter in ActionQueue absent deep links', () => {
    const html = renderToStaticMarkup(
      createElement(ActionQueue, { data: sampleData }),
    );
    expect(html).toContain(
      '/coordinator/courses?program=p-cse&amp;term=t-fall&amp;q=CSE+214-01',
    );
  });

  it('renders contextual action labels in CoordinatorCourseDirectory', () => {
    const html = renderToStaticMarkup(
      createElement(CoordinatorCourseDirectory, {
        programId: 'p-cse',
        termId: 't-fall',
        onScopeChange: vi.fn(),
      }),
    );
    expect(html).toContain('for CSE 214-01');
    expect(html).toContain('Approved, revision pending');
  });
});
