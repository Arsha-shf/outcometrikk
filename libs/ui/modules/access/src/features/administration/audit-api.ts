import type { DataTableSort } from '@outcometrik/ui';
import { appendTableOrdering } from './table-ordering';
import { ApiError, request } from '@outcometrik/api';
import { isRecord, isScope, type Scope } from '../session/api';

export interface AuditCategory {
  slug: string;
  label: string;
}
export interface AuditEntry {
  id: string;
  action: string;
  actor: string;
  subject: string | null;
  scope: Scope;
  occurred_at: string;
}
export interface AuditFeedPage {
  scope_id: string;
  categories: AuditCategory[];
  results: AuditEntry[];
  total: number;
  page: number;
  page_size: number;
}
export interface AuditFilters {
  actor: string;
  category: string;
  dateFrom: string;
  dateTo: string;
}

export const emptyAuditFilters: AuditFilters = {
  actor: '',
  category: '',
  dateFrom: '',
  dateTo: '',
};

export function hasActiveAuditFilters(filters: AuditFilters) {
  return Object.values(filters).some((value) => value.trim() !== '');
}

function isCategory(value: unknown): value is AuditCategory {
  return (
    isRecord(value) &&
    typeof value.slug === 'string' &&
    typeof value.label === 'string'
  );
}
function isEntry(value: unknown): value is AuditEntry {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.action === 'string' &&
    typeof value.actor === 'string' &&
    (value.subject === null || typeof value.subject === 'string') &&
    isScope(value.scope) &&
    typeof value.occurred_at === 'string'
  );
}

export function parseAuditFeed(value: unknown): AuditFeedPage {
  if (
    !isRecord(value) ||
    typeof value.scope_id !== 'string' ||
    !Array.isArray(value.categories) ||
    !value.categories.every(isCategory) ||
    !Array.isArray(value.results) ||
    !value.results.every(isEntry) ||
    !['total', 'page', 'page_size'].every(
      (key) => typeof value[key] === 'number',
    )
  )
    throw new ApiError('unexpected', 200);
  return value as unknown as AuditFeedPage;
}

export function auditFeedParams(
  scope: string,
  filters: AuditFilters,
  page: number,
) {
  const params = new URLSearchParams({ scope, page: String(page) });
  const actor = filters.actor.trim();
  if (actor) params.set('actor', actor);
  if (filters.category) params.set('category', filters.category);
  if (filters.dateFrom) params.set('date_from', filters.dateFrom);
  if (filters.dateTo) params.set('date_to', filters.dateTo);
  return params;
}

export async function getAuditFeed(
  scope: string,
  filters: AuditFilters,
  page: number,
  signal?: AbortSignal,
  search = '',
  sort?: DataTableSort | null,
) {
  const params = auditFeedParams(scope, filters, page);
  if (search) params.set('search', search);
  appendTableOrdering(params, sort);
  return parseAuditFeed(
    await request(`/api/access/audit-feed/?${params}`, {
      signal,
      cache: 'no-store',
    }),
  );
}
