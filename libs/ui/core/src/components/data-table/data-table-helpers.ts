import type { DataTableFilterValue, DataTableFilters, DataTableSort } from './data-table.types';

/** Pure helper to advance a sort cycle (`none` -> `asc` -> `desc` -> `none`). */
export function nextSortState(
  current: DataTableSort | null,
  key: string,
): DataTableSort | null {
  if (!current || current.key !== key) {
    return { key, direction: 'asc' };
  }
  if (current.direction === 'asc') {
    return { key, direction: 'desc' };
  }
  return null;
}

/** Pure helper to sort rows deterministically given an accessor map. */
export function sortDataRows<T>(
  rows: readonly T[],
  sort: DataTableSort | null,
  accessors: Record<string, (row: T) => string | number | null | undefined>,
): T[] {
  if (!sort) return [...rows];
  const accessor = accessors[sort.key];
  if (!accessor) return [...rows];

  const factor = sort.direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = accessor(a);
    const bv = accessor(b);
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === 'number' && typeof bv === 'number') {
      return (av - bv) * factor;
    }
    return String(av).localeCompare(String(bv)) * factor;
  });
}

/** Pure helper to slice rows for a 1-indexed page. */
export function paginateDataRows<T>(
  rows: readonly T[],
  page: number,
  pageSize: number,
): T[] {
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * pageSize;
  return rows.slice(start, start + pageSize);
}

export function filterDataRows<T>(
  rows: readonly T[],
  search: string,
  getSearchText: (row: T) => string,
  filters: DataTableFilters,
  accessors: Record<string, (row: T) => DataTableFilterValue>,
): T[] {
  const needle = search.trim().toLocaleLowerCase();
  const active = Object.entries(filters).filter(([, value]) => value);
  return rows.filter((row) => {
    if (needle && !getSearchText(row).toLocaleLowerCase().includes(needle)) return false;
    return active.every(([key, selected]) => {
      const accessor = accessors[key];
      if (!accessor) return true;
      const value = accessor(row);
      if (Array.isArray(value)) return value.some((item) => item.toLocaleLowerCase() === selected.toLocaleLowerCase());
      return value !== null && value !== undefined && String(value).toLocaleLowerCase() === selected.toLocaleLowerCase();
    });
  });
}
