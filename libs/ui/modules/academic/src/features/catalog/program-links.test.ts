import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  linkedProgramIds,
  syncProgramLinks,
  termPeriod,
} from './program-links';

afterEach(() => vi.unstubAllGlobals());

describe('linkedProgramIds', () => {
  it('returns every approved, currently effective program of a course', () => {
    const link = (program: string, extra = {}) => ({
      id: program,
      program,
      course: 'c1',
      status: 'approved',
      effective_from: '2026-01-01',
      ...extra,
    });
    const links = [
      link('cse'),
      link('swe', { effective_from: '2026-12-23', effective_to: '2026-12-23' }),
      link('old', { effective_to: '2020-01-01' }),
      link('future', { effective_from: '2027-01-01' }),
      link('draft', { status: 'proposed' }),
      link('disabled', { status: 'inactive' }),
    ];
    expect(linkedProgramIds(links, 'c1', '2026-12-23')).toEqual(['cse', 'swe']);
  });
});

describe('syncProgramLinks', () => {
  it('fetches current links, creates new ones, reactivates existing ones, and deactivates removed ones as inactive', async () => {
    const fetcher = vi
      .fn()
      .mockImplementation(async (url: string, init?: RequestInit) => {
        if (!init?.method || init.method === 'GET') {
          return Response.json({
            count: 2,
            next: null,
            previous: null,
            results: [
              {
                id: 'link-cse',
                program: 'cse',
                course: 'c1',
                status: 'approved',
                effective_from: '2026-01-01',
                effective_to: null,
              },
              {
                id: 'link-swe',
                program: 'swe',
                course: 'c1',
                status: 'inactive',
                effective_from: '2025-01-01',
                effective_to: '2026-01-01',
              },
            ],
          });
        }
        if (init.method === 'POST') {
          return Response.json({ id: 'link-new' }, { status: 201 });
        }
        return Response.json({ id: 'link-updated' });
      });
    vi.stubGlobal('document', { cookie: 'csrftoken=test-token' });
    vi.stubGlobal('fetch', fetcher);

    await syncProgramLinks('c1', ['swe', 'ee'], '2026-12-23');

    const [getCall, reactivateCall, createCall, deactivateCall] =
      fetcher.mock.calls;
    expect(
      new URL(getCall[0], 'http://localhost').searchParams.get('course'),
    ).toBe('c1');

    expect(reactivateCall[0]).toBe('/api/v1/program-courses/link-swe/');
    expect(reactivateCall[1].method).toBe('PATCH');
    expect(JSON.parse(reactivateCall[1].body)).toEqual({
      status: 'approved',
      effective_to: null,
    });

    expect(createCall[0]).toBe('/api/v1/program-courses/');
    expect(createCall[1].method).toBe('POST');
    expect(JSON.parse(createCall[1].body)).toEqual({
      program: 'ee',
      course: 'c1',
      status: 'approved',
      effective_from: '2026-12-23',
    });

    expect(deactivateCall[0]).toBe('/api/v1/program-courses/link-cse/');
    expect(deactivateCall[1].method).toBe('PATCH');
    expect(JSON.parse(deactivateCall[1].body)).toEqual({
      status: 'inactive',
    });
  });
});

describe('termPeriod', () => {
  it('separates historical, active and upcoming terms including boundaries and missing dates', () => {
    const term = { id: 't', starts_at: '2026-09-01', ends_at: '2027-01-15' };
    expect(termPeriod(term, '2027-02-01')).toBe('Historical');
    expect(termPeriod(term, '2027-01-15')).toBe('Active');
    expect(termPeriod(term, '2026-12-23')).toBe('Active');
    expect(termPeriod(term, '2026-09-01')).toBe('Active');
    expect(termPeriod(term, '2026-08-01')).toBe('Upcoming');
    expect(termPeriod({ id: 'missing' }, '2026-12-23')).toBe('—');
  });
});
