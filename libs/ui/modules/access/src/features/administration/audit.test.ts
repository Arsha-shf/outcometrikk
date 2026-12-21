import { afterEach, expect, it, vi } from 'vitest';
import {
  auditFeedParams,
  emptyAuditFilters,
  getAuditFeed,
  hasActiveAuditFilters,
  parseAuditFeed,
} from './audit-api';
import { auditRange, formatProvenance } from './audit-format';

const scope = {
  id: 'offering-1',
  kind: 'offering',
  label: 'CSE 311',
  parent_id: 'program-1',
};
const feed = {
  scope_id: 'institution-a',
  categories: [{ slug: 'role.assign', label: 'Role assignments' }],
  results: [
    {
      id: 'event-1',
      action: 'role.assigned',
      actor: 'admin',
      subject: null,
      scope,
      occurred_at: '2026-11-18T14:22:00Z',
    },
  ],
  total: 1,
  page: 1,
  page_size: 20,
};

afterEach(() => vi.unstubAllGlobals());

it('validates audit feed payloads before displaying them', () => {
  expect(parseAuditFeed(feed)).toEqual(feed);
  for (const value of [
    null,
    { ...feed, results: [{ ...feed.results[0], scope: 'offering-1' }] },
    { ...feed, results: [{ ...feed.results[0], subject: 7 }] },
    { ...feed, categories: [{ slug: 'role.assign' }] },
    { ...feed, total: '1' },
  ])
    expect(() => parseAuditFeed(value)).toThrow();
});

it('sends only the filters that are set', () => {
  expect(auditFeedParams('inst', emptyAuditFilters, 1).toString()).toBe(
    'scope=inst&page=1',
  );
  const params = auditFeedParams(
    'inst',
    {
      actor: ' Ada & Grace ',
      category: 'grades.correct',
      dateFrom: '2026-11-01',
      dateTo: '2026-11-30',
    },
    3,
  );
  expect(params.get('actor')).toBe('Ada & Grace');
  expect(params.get('category')).toBe('grades.correct');
  expect(params.get('date_from')).toBe('2026-11-01');
  expect(params.get('date_to')).toBe('2026-11-30');
  expect(params.get('page')).toBe('3');
});

it('detects active filters, ignoring blank input', () => {
  expect(hasActiveAuditFilters(emptyAuditFilters)).toBe(false);
  expect(hasActiveAuditFilters({ ...emptyAuditFilters, actor: '  ' })).toBe(
    false,
  );
  expect(
    hasActiveAuditFilters({ ...emptyAuditFilters, dateTo: '2026-11-30' }),
  ).toBe(true);
});

it('requests the audit endpoint uncached with encoded filters', async () => {
  const fetcher = vi.fn().mockImplementation(async () => Response.json(feed));
  vi.stubGlobal('fetch', fetcher);
  await getAuditFeed('inst', { ...emptyAuditFilters, actor: 'a&b' }, 2);
  const url = new URL(fetcher.mock.calls[0][0], 'http://localhost');
  expect(url.pathname).toBe('/api/access/audit-feed/');
  expect(url.searchParams.get('actor')).toBe('a&b');
  expect(url.searchParams.get('page')).toBe('2');
});

it('formats absolute provenance timestamps on a 24-hour clock', () => {
  expect(formatProvenance('2026-11-18T14:22:00Z', 'UTC')).toBe(
    'Nov 18, 2026 · 14:22',
  );
  expect(formatProvenance('2026-11-18T00:05:00Z', 'UTC')).toBe(
    'Nov 18, 2026 · 00:05',
  );
  expect(formatProvenance('2026-11-18T14:22:00Z', 'Europe/Istanbul')).toBe(
    'Nov 18, 2026 · 17:22',
  );
  expect(formatProvenance('not a date')).toBe('not a date');
});

it('describes the visible event range', () => {
  expect(auditRange(1, 20, 0)).toBe('0 events');
  expect(auditRange(2, 20, 33)).toBe('Showing 21–33 of 33 events');
});
