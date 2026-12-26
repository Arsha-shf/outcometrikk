import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  mutationIndex: 0,
  mutations: [
    {
      isPending: false,
      isError: false,
      error: null as unknown,
      mutate: vi.fn(),
      reset: vi.fn(),
    },
    {
      isPending: false,
      isError: false,
      error: null as unknown,
      mutate: vi.fn(),
      reset: vi.fn(),
    },
  ],
}));

vi.mock('@outcometrik/access', () => ({
  errorMessage: (error: unknown) =>
    error instanceof Error ? error.message : 'Request failed',
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: () => {
    const mutation =
      mockState.mutations[mockState.mutationIndex % mockState.mutations.length];
    mockState.mutationIndex += 1;
    return mutation;
  },
}));

vi.mock('@outcometrik/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@outcometrik/ui')>();
  return {
    ...actual,
    Dialog: ({ children }: { children?: ReactNode }) =>
      createElement('div', { 'data-dialog': 'true' }, children),
    DialogContent: ({ children }: { children?: ReactNode }) =>
      createElement('div', { 'data-dialog-content': 'true' }, children),
    DialogTitle: ({ children }: { children?: ReactNode }) =>
      createElement('h2', null, children),
    DialogDescription: ({ children }: { children?: ReactNode }) =>
      createElement('p', null, children),
  };
});

vi.mock('../workspace/roster-import', () => ({
  RosterCsvImportPanel: () => null,
}));

import { CatalogRecordForm } from './catalog-record-form';
import { CatalogResourceTable } from './catalog-resource-table';
import type { CatalogData } from './catalog-schema';
import { OfferingRoster } from './offering-roster';

const sampleData: CatalogData = {
  departments: [{ id: 'dept-1', code: 'ENG', name: 'Engineering' }],
  programs: [
    {
      id: 'prog-cse',
      department: 'dept-1',
      code: 'CSE',
      title: 'Computer Engineering',
      status: 'active',
    },
    {
      id: 'prog-swe',
      department: 'dept-1',
      code: 'SWE',
      title: 'Software Engineering',
      status: 'active',
    },
  ],
  terms: [
    {
      id: 'term-1',
      institution: 'inst-1',
      year: 2026,
      season: 'fall',
      starts_at: '2026-09-01',
      ends_at: '2027-01-15',
    },
  ],
  courses: [
    {
      id: 'course-1',
      home_department: 'dept-1',
      code: 'CSE214',
      title: 'Algorithms',
      credits: 3,
      ects: 6,
      active: true,
    },
  ],
  'program-courses': [
    {
      id: 'link-1',
      program: 'prog-cse',
      course: 'course-1',
      status: 'approved',
      effective_from: '2026-01-01',
      effective_to: null,
    },
  ],
  offerings: [
    {
      id: 'off-1',
      program: 'prog-cse',
      course: 'course-1',
      term: 'term-1',
      section: '01',
      status: 'active',
    },
  ],
  'program-memberships': [],
  'instructor-assignments': [],
  enrollments: [
    {
      id: 'enr-1',
      offering: 'off-1',
      student: 101,
      status: 'enrolled',
      attempt_number: 1,
    },
    {
      id: 'enr-2',
      offering: 'off-1',
      student: 102,
      status: 'withdrawn',
      attempt_number: 1,
    },
    {
      id: 'enr-3',
      offering: 'off-1',
      student: 103,
      status: 'completed',
      attempt_number: 1,
    },
  ],
};

beforeEach(() => {
  mockState.mutationIndex = 0;
  for (const mutation of mockState.mutations) {
    mutation.isPending = false;
    mutation.isError = false;
    mutation.error = null;
    mutation.mutate.mockReset();
    mutation.reset.mockReset();
  }
});

describe('CatalogRecordForm', () => {
  it('locks immutable term fields on edit', () => {
    const html = renderToStaticMarkup(
      createElement(CatalogRecordForm, {
        resource: 'terms',
        institutionId: 'inst-1',
        data: sampleData,
        record: sampleData.terms[0],
        onSaved: vi.fn(),
      }),
    );
    expect(html).toContain('Save changes');
    expect(html).toMatch(/id="catalog-year"[^>]*disabled/);
    expect(html).toMatch(/id="catalog-season"[^>]*disabled/);
    expect(html).not.toMatch(/id="catalog-starts_at"[^>]*disabled/);
  });

  it('locks immutable course code on edit and hides home_department', () => {
    const html = renderToStaticMarkup(
      createElement(CatalogRecordForm, {
        resource: 'courses',
        institutionId: 'inst-1',
        data: sampleData,
        record: sampleData.courses[0],
        onSaved: vi.fn(),
      }),
    );
    expect(html).toMatch(/id="catalog-code"[^>]*disabled/);
    expect(html).not.toContain('catalog-home_department');
    expect(html).toContain('catalog-programs');
  });
});

describe('CatalogResourceTable', () => {
  it('renders contextual action labels and linked program badges for offerings', () => {
    const html = renderToStaticMarkup(
      createElement(CatalogResourceTable, {
        resource: 'offerings',
        institutionId: 'inst-1',
        data: sampleData,
        onSaved: vi.fn(),
      }),
    );
    expect(html).toContain(
      'aria-label="Edit CSE214 · Algorithms · 01 · 2026 · fall"',
    );
    expect(html).toContain(
      'aria-label="Roster for CSE214 · Algorithms · 01 · 2026 · fall"',
    );
    expect(html).toContain('>CSE<');
  });
});

describe('OfferingRoster', () => {
  it('renders contextual roster actions and omits Withdraw for completed rows', () => {
    const html = renderToStaticMarkup(
      createElement(OfferingRoster, {
        offering: sampleData.offerings[0],
        label: 'CSE214 · 01',
        data: sampleData,
        onClose: vi.fn(),
      }),
    );
    expect(html).toContain('aria-label="Withdraw student 101"');
    expect(html).toContain('aria-label="Re-enroll student 102"');
    expect(html).not.toContain('Withdraw student 103');
    expect(html).not.toContain('Re-enroll student 103');
  });

  it('shows empty state and error alerts when a roster mutation fails', () => {
    mockState.mutations[0].isError = true;
    mockState.mutations[0].error = new Error('Student lacks active role');
    const html = renderToStaticMarkup(
      createElement(OfferingRoster, {
        offering: { id: 'off-empty' },
        label: 'CSE311 · 01',
        data: sampleData,
        onClose: vi.fn(),
      }),
    );
    expect(html).toContain('No students enrolled yet.');
    expect(html).toContain('Unable to update roster');
    expect(html).toContain('Student lacks active role');
  });
});
