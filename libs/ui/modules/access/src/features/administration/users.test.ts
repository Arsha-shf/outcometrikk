import { expect, it } from 'vitest';
import { IMPORT_TEMPLATE, credentialsCsv } from './import-csv';
import { parseGrantList, parseImportReport } from './users-api';

const user = {
  id: 4,
  username: 'ada',
  email: 'ada@example.edu',
  first_name: 'Ada',
  last_name: 'Lovelace',
  is_active: true,
};
const scope = {
  id: 'offering-1',
  kind: 'offering',
  label: 'CSE 311',
  parent_id: 'program-1',
};
const grants = {
  scope_id: 'inst',
  results: [
    {
      id: 'g1',
      capability: 'grades.export',
      user,
      scope,
      granted_by: 'admin',
      granted_at: '2026-11-18T14:22:00Z',
    },
  ],
  total: 1,
  page: 1,
  page_size: 20,
};
const row = {
  row: 2,
  username: 'ada',
  email: 'ada@example.edu',
  first_name: 'Ada',
  last_name: 'Lovelace',
  role: 'student',
  errors: [],
};
const report = {
  dry_run: true,
  summary: { total: 1, valid: 1, invalid: 0 },
  rows: [row],
};

it('validates direct grant lists', () => {
  expect(parseGrantList(grants)).toEqual(grants);
  expect(
    parseGrantList({
      ...grants,
      results: [{ ...grants.results[0], granted_by: null }],
    }).results[0].granted_by,
  ).toBeNull();
  for (const value of [
    null,
    { ...grants, total: '1' },
    { ...grants, results: [{ ...grants.results[0], scope: 'x' }] },
    { ...grants, results: [{ ...grants.results[0], granted_by: 3 }] },
  ])
    expect(() => parseGrantList(value)).toThrow();
});

it('validates import previews', () => {
  expect(parseImportReport(report)).toEqual(report);
  for (const value of [
    null,
    { ...report, dry_run: 'yes' },
    { ...report, summary: { total: 1 } },
    { ...report, rows: [{ ...row, errors: [1] }] },
  ])
    expect(() => parseImportReport(value)).toThrow();
});

it('quotes values in the credentials file', () => {
  const entry = (username: string, value: string) => ({
    username,
    temporary_password: value,
  });
  expect(credentialsCsv([entry('ada', 'one'), entry('a,b', 'x"y')])).toBe(
    'username,temporary_password\nada,one\n"a,b","x""y"\n',
  );
});

it('ships a template with exactly the supported columns', () => {
  expect(IMPORT_TEMPLATE.split('\n')[0]).toBe(
    'username,email,first_name,last_name,role',
  );
});
