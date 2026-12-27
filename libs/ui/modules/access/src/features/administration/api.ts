import type { DataTableSort } from '@outcometrik/ui';
import { appendTableOrdering } from './table-ordering';
import { ApiError, request } from '@outcometrik/api';
import { isRecord, isUser } from '../session/api';
import { parseDashboard } from './dashboard-parser';

export async function getDashboard(
  scope: string,
  search: string,
  page: number,
  signal?: AbortSignal,
  role = '',
  sort?: DataTableSort | null,
) {
  const params = new URLSearchParams({ scope, search, page: String(page) });
  appendTableOrdering(params, sort);
  if (role) params.set('role', role);
  return parseDashboard(
    await request(`/api/access/dashboard/?${params}`, {
      signal,
      cache: 'no-store',
    }),
  );
}
interface AccountInput {
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  password: string;
  scope: string;
  role: string;
}
export async function createAccount(body: AccountInput) {
  const data = await request('/api/access/accounts/', { method: 'POST', body });
  if (!isUser(data)) throw new ApiError('unexpected', 201);
  return data;
}
export async function assignAccess(body: {
  user: number;
  scope: string;
  role?: string;
  capability?: string;
  capabilities?: string[];
}) {
  const data = await request('/api/access/assignments/', {
    method: 'POST',
    body,
  });
  if (
    !isRecord(data) ||
    !(
      typeof data.id === 'string' ||
      (Array.isArray(data.ids) &&
        data.ids.every((id) => typeof id === 'string'))
    )
  )
    throw new ApiError('unexpected', 201);
}
export async function revokeAccess(kind: 'roles' | 'grants', id: string) {
  await request(`/api/access/${kind}/${id}/`, { method: 'DELETE' });
}
export async function activateAccount(id: number, password: string) {
  const data = await request(`/api/access/accounts/${id}/activate/`, {
    method: 'POST',
    body: { password },
  });
  if (!isUser(data)) throw new ApiError('unexpected', 200);
}
