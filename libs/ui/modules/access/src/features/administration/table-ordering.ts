import type { DataTableSort } from '@outcometrik/ui';

export function appendTableOrdering(
  params: URLSearchParams,
  sort?: DataTableSort | null,
) {
  if (sort)
    params.set('ordering', (sort.direction === 'desc' ? '-' : '') + sort.key);
}
