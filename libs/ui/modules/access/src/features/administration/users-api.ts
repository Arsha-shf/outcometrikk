import type { DataTableSort } from '@outcometrik/ui';
import { appendTableOrdering } from './table-ordering';
import { ApiError, request } from '@outcometrik/api';
import {
  isRecord,
  isScope,
  isUser,
  type Scope,
  type User,
} from '../session/api';

export interface GrantRow {
  id: string;
  capability: string;
  user: User;
  scope: Scope;
  granted_by: string | null;
  granted_at: string;
}
export interface GrantList {
  scope_id: string;
  results: GrantRow[];
  total: number;
  page: number;
  page_size: number;
}
export interface TemporaryPassword {
  username: string;
  temporary_password: string;
}
interface ImportRow {
  row: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  errors: string[];
}
interface ImportSummary {
  total: number;
  valid: number;
  invalid: number;
}
export interface ImportReport {
  dry_run: boolean;
  summary: ImportSummary;
  rows: ImportRow[];
  credentials?: TemporaryPassword[];
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number';

function isGrantRow(value: unknown): value is GrantRow {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.capability) &&
    isUser(value.user) &&
    isScope(value.scope) &&
    (value.granted_by === null || isString(value.granted_by)) &&
    isString(value.granted_at)
  );
}
export function parseGrantList(value: unknown): GrantList {
  if (
    !isRecord(value) ||
    !isString(value.scope_id) ||
    !Array.isArray(value.results) ||
    !value.results.every(isGrantRow) ||
    !['total', 'page', 'page_size'].every((key) => isNumber(value[key]))
  )
    throw new ApiError('unexpected', 200);
  return value as unknown as GrantList;
}
export async function getGrants(
  scope: string,
  page: number,
  signal?: AbortSignal,
  search = '',
  kind = '',
  sort?: DataTableSort | null,
) {
  const params = new URLSearchParams({ scope, page: String(page) });
  if (search) params.set('search', search);
  if (kind) params.set('kind', kind);
  appendTableOrdering(params, sort);
  return parseGrantList(
    await request(`/api/access/grants/?${params}`, {
      signal,
      cache: 'no-store',
    }),
  );
}

function isTemporaryPassword(value: unknown): value is TemporaryPassword {
  return (
    isRecord(value) &&
    isString(value.username) &&
    isString(value.temporary_password)
  );
}
export async function resetPassword(userId: number, institution: string) {
  const data = await request(`/api/access/accounts/${userId}/reset-password/`, {
    method: 'POST',
    body: { scope: institution },
  });
  if (!isTemporaryPassword(data)) throw new ApiError('unexpected', 200);
  return data;
}

function isImportRow(value: unknown): value is ImportRow {
  return (
    isRecord(value) &&
    isNumber(value.row) &&
    ['username', 'email', 'first_name', 'last_name', 'role'].every((key) =>
      isString(value[key]),
    ) &&
    Array.isArray(value.errors) &&
    value.errors.every(isString)
  );
}
export function parseImportReport(value: unknown): ImportReport {
  if (
    !isRecord(value) ||
    typeof value.dry_run !== 'boolean' ||
    !isRecord(value.summary) ||
    !['total', 'valid', 'invalid'].every((key) =>
      isNumber((value.summary as Record<string, unknown>)[key]),
    ) ||
    !Array.isArray(value.rows) ||
    !value.rows.every(isImportRow) ||
    (value.credentials !== undefined &&
      !(
        Array.isArray(value.credentials) &&
        value.credentials.every(isTemporaryPassword)
      ))
  )
    throw new ApiError('unexpected', 200);
  return value as unknown as ImportReport;
}
export async function importUsers(scope: string, csv: string, dryRun: boolean) {
  return parseImportReport(
    await request('/api/access/accounts/import/', {
      method: 'POST',
      body: { scope, csv, dry_run: dryRun },
    }),
  );
}
