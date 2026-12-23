import { describe, expect, it } from 'vitest';
import { linkedProgramIds, termPeriod } from './program-links';

describe('linkedProgramIds', () => {
  it('returns every approved, current program of a course', () => {
    const link = (program: string, extra = {}) => ({
      id: program,
      program,
      course: 'c1',
      status: 'approved',
      ...extra,
    });
    const links = [
      link('cse'),
      link('swe'),
      link('old', { effective_to: '2020-01-01' }),
      link('draft', { status: 'proposed' }),
    ];
    expect(linkedProgramIds(links, 'c1', '2026-12-23')).toEqual(['cse', 'swe']);
  });
});

describe('termPeriod', () => {
  it('separates historical, active and upcoming terms', () => {
    const term = { id: 't', starts_at: '2026-09-01', ends_at: '2027-01-15' };
    expect(termPeriod(term, '2027-02-01')).toBe('Historical');
    expect(termPeriod(term, '2026-12-23')).toBe('Active');
    expect(termPeriod(term, '2026-08-01')).toBe('Upcoming');
  });
});
