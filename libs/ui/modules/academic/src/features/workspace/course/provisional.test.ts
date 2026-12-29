import { afterEach, expect, it, vi } from 'vitest';
import {
  getProvisionalScores,
  parseScore,
  type ProvisionalScore,
} from './provisional-api';
import { buildProvisionalTable, toCell } from './provisional-rows';

const score = (over: Partial<ProvisionalScore>): ProvisionalScore => ({
  level: 'lo',
  student: 1,
  outcome_code: 'LO1',
  value: '86.0',
  display_value: '86.0',
  coverage: '1.0000',
  status: 'OK',
  evidence: { missing: [], exemptions: [] },
  ...over,
});

afterEach(() => vi.unstubAllGlobals());

it('shows exact decimals and keeps a measured zero distinct from null', () => {
  expect(toCell(score({ display_value: '86.0' })).text).toBe('86.0');
  expect(toCell(score({ value: '0.0', display_value: '0.0' })).text).toBe(
    '0.0',
  );
  const none = toCell(
    score({ status: 'NOT_ASSESSED', value: null, display_value: null }),
  );
  expect(none).toEqual({ text: '— Not assessed', tone: 'muted', note: null });
});

it('explains blocked outcomes and exempt renormalization', () => {
  const blocked = toCell(
    score({
      status: 'INCOMPLETE',
      value: null,
      display_value: null,
      evidence: { missing: ['Final'], exemptions: [] },
    }),
  );
  expect(blocked.tone).toBe('blocked');
  expect(blocked.note).toBe('Blocked by absent Final');
  const renormalized = toCell(
    score({
      evidence: { missing: [], exemptions: [{ assessment_code: 'Quiz' }] },
    }),
  );
  expect(renormalized.note).toBe('Renormalized without exempt Quiz');
});

it('builds one row per active student with sorted outcome columns', () => {
  const roster = [
    { enrollment_id: 'e2', student_id: 2, name: 'Zeynep', status: 'withdrawn' },
    { enrollment_id: 'e1', student_id: 1, name: 'Deniz', status: 'enrolled' },
  ];
  const table = buildProvisionalTable(roster, [
    score({ outcome_code: 'LO10' }),
    score({ outcome_code: 'LO2', display_value: '82.9' }),
    score({ level: 'course_po', outcome_code: 'PO1', display_value: '85.0' }),
    score({
      level: 'course_po',
      outcome_code: 'PO2',
      status: 'NOT_ASSESSED',
      value: null,
      display_value: null,
    }),
    score({ level: 'cumulative_po', outcome_code: 'PO9' }),
    score({ student: 2, outcome_code: 'LO2' }),
  ]);
  expect(table.loCodes).toEqual(['LO2', 'LO10']);
  expect(table.poCodes).toEqual(['PO1']);
  expect(table.rows.map((r) => r.name)).toEqual(['Deniz']);
  expect(table.rows[0].cells['lo:LO2'].text).toBe('82.9');
  expect(table.rows[0].cells['course_po:PO1'].text).toBe('85.0');
});

it('rejects malformed score rows', () => {
  expect(() => parseScore({ ...score({}), status: 'DONE' })).toThrow();
  expect(() => parseScore({ ...score({}), student: '1' })).toThrow();
  expect(parseScore(score({}))).toMatchObject({ outcome_code: 'LO1' });
});

it('creates an offering run, then reads its scores', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: 'run-1' }, { status: 201 }))
    .mockResolvedValueOnce(Response.json([score({})]));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('document', { cookie: 'csrftoken=token' });
  const rows = await getProvisionalScores('off-1');
  expect(rows).toHaveLength(1);
  const [createUrl, createInit] = fetchMock.mock.calls[0];
  expect(String(createUrl)).toContain('/api/v1/calculation-runs/offering/');
  expect(createInit.method).toBe('POST');
  expect(JSON.parse(createInit.body)).toEqual({ offering: 'off-1' });
  expect(String(fetchMock.mock.calls[1][0])).toContain(
    '/api/v1/calculation-runs/run-1/scores/',
  );
});
