import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@outcometrik/api';
import { getCoordinatorDashboard, type CoordinatorAction } from './api';
import { describeAction, formatCoverage, scopedHref } from './helpers';

afterEach(() => vi.unstubAllGlobals());

const base: CoordinatorAction = {
  kind: 'syllabus_approval',
  offering_id: 'o1',
  offering_label: 'CSE 311-01',
  count: null,
  syllabus_id: 's1',
  codes: [],
};

describe('coordinator helpers', () => {
  it('drops empty params and keeps the hash', () => {
    expect(scopedHref('/x', { a: '1', b: null, c: '' }, '#h')).toBe('/x?a=1#h');
    expect(scopedHref('/x', {})).toBe('/x');
  });

  it('deep-links a pending approval to its syllabus', () => {
    expect(
      describeAction(base, { selected_program: 'p1', selected_term: 't1' })
        .href,
    ).toBe('/coordinator/approvals?program=p1&syllabus=s1');
  });

  it('names the program series when a stale action has no offering', () => {
    const action = {
      ...base,
      kind: 'stale_publication' as const,
      offering_label: null,
    };
    expect(
      describeAction(action, { selected_program: 'p1', selected_term: 't1' })
        .title,
    ).toBe('Program publication');
  });

  it('preserves selected_term on absent action deep links', () => {
    const action: CoordinatorAction = {
      ...base,
      kind: 'absent',
      count: 3,
      syllabus_id: null,
    };
    const copy = describeAction(action, {
      selected_program: 'p1',
      selected_term: 't-fall',
    });
    expect(copy.detail).toBe('3 blocking absent grades');
    expect(copy.href).toBe(
      '/coordinator/courses?program=p1&term=t-fall&q=CSE+311-01',
    );
  });

  it('links unmapped outcomes to the course PO weights section', () => {
    const action: CoordinatorAction = {
      ...base,
      kind: 'unmapped',
      offering_id: null,
      offering_label: null,
      syllabus_id: null,
      codes: ['PO6', 'PO8'],
    };
    const copy = describeAction(action, {
      selected_program: 'p1',
      selected_term: 't1',
    });
    expect(copy.title).toBe('PO6, PO8');
    expect(copy.href).toBe(
      '/coordinator/approvals?program=p1#course-po-weights',
    );
  });

  it('formats coverage ratios as whole percentages', () => {
    expect(formatCoverage('0.8182')).toBe('81.8%');
  });
});

describe('getCoordinatorDashboard', () => {
  it('requests with program/term query params and validates payload shape', async () => {
    const validPayload = {
      programs: [],
      selected_program: 'p1',
      terms: [],
      selected_term: 't1',
      threshold: 60,
      active_po_set_version: 2,
      publication: null,
      outcomes: [],
      offerings: [],
      unoffered_courses: [],
      actions: [],
    };
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json(validPayload))
      .mockResolvedValueOnce(Response.json({ bad: true }));
    vi.stubGlobal('fetch', fetcher);

    await expect(
      getCoordinatorDashboard({ programId: 'p1', termId: 't1' }),
    ).resolves.toEqual(validPayload);
    expect(fetcher.mock.calls[0][0]).toBe(
      '/api/v1/coordinator-dashboard/?program=p1&term=t1',
    );
    expect(fetcher.mock.calls[0][1].cache).toBe('no-store');

    await expect(getCoordinatorDashboard({})).rejects.toThrow(ApiError);
  });
});
