import { describe, expect, it } from 'vitest';
import type { CoordinatorAction } from './api';
import { describeAction, formatCoverage, scopedHref } from './helpers';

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
    expect(describeAction(base, { selected_program: 'p1' }).href).toBe(
      '/coordinator/approvals?program=p1&syllabus=s1',
    );
  });

  it('names the program series when a stale action has no offering', () => {
    const action = {
      ...base,
      kind: 'stale_publication' as const,
      offering_label: null,
    };
    expect(describeAction(action, { selected_program: 'p1' }).title).toBe(
      'Program publication',
    );
  });

  it('formats coverage ratios as whole percentages', () => {
    expect(formatCoverage('0.8182')).toBe('82%');
  });
});
