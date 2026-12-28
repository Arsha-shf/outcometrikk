'use client';

import * as React from 'react';
import {
  ChevronDownIcon,
  ChevronsUpDownIcon,
  ChevronUpIcon,
} from 'lucide-react';
import { useControllableState } from '../../hooks/use-controllable-state';
import { cn } from '../../utils/cn';
import { DataTableContext } from './data-table.context';
import { nextSortState } from './data-table-helpers';
import type {
  DataTableBodyProps,
  DataTableCaptionProps,
  DataTableCellProps,
  DataTableContainerProps,
  DataTableContentProps,
  DataTableFooterProps,
  DataTableHeadProps,
  DataTableHeaderProps,
  DataTableProps,
  DataTableRowProps,
  DataTableSort,
} from './data-table.types';
import {
  dataTableHeadVariants,
  dataTableRowVariants,
  dataTableVariants,
} from './data-table.variants';

/** Compound DataTable root coordinating controlled/uncontrolled sort, search, selection, and pagination. */
export function DataTable({
  className,
  density = 'default',
  sort: sortProp,
  defaultSort = null,
  onSortChange,
  filters: filtersProp,
  defaultFilters = {},
  onFiltersChange,
  search: searchProp,
  defaultSearch = '',
  onSearchChange,
  selectedIds: selectedIdsProp,
  defaultSelectedIds = [],
  onSelectedIdsChange,
  page: pageProp,
  defaultPage = 1,
  pageSize = 25,
  totalCount = 0,
  onPageChange,
  children,
  ...props
}: DataTableProps) {
  const [sort, setSort] = useControllableState<DataTableSort | null>({
    prop: sortProp,
    defaultProp: defaultSort,
    onChange: onSortChange,
  });

  const [filters, setFilters] = useControllableState({
    prop: filtersProp,
    defaultProp: defaultFilters,
    onChange: onFiltersChange,
  });

  const [search, setSearchState] = useControllableState<string>({
    prop: searchProp,
    defaultProp: defaultSearch,
    onChange: onSearchChange,
  });

  const [selectedIds, setSelectedIds] = useControllableState<string[]>({
    prop: selectedIdsProp,
    defaultProp: defaultSelectedIds,
    onChange: onSelectedIdsChange,
  });

  const [page, setPage] = useControllableState<number>({
    prop: pageProp,
    defaultProp: defaultPage,
    onChange: onPageChange,
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / Math.max(1, pageSize)));

  // Rows can shrink under the reader (refetch, filter): step back to the last page.
  React.useEffect(() => {
    if (totalCount > 0 && page > totalPages) setPage(totalPages);
  }, [page, totalPages, totalCount, setPage]);

  const toggleSort = React.useCallback(
    (key: string) => {
      setSort((prev) => nextSortState(prev, key));
    },
    [setSort],
  );

  const setFilter = React.useCallback(
    (key: string, value: string) => {
      setFilters((current) => {
        if ((current[key] ?? '') === value) return current;
        const next = { ...current };
        if (value) next[key] = value;
        else delete next[key];
        return next;
      });
      setPage(1);
    },
    [setFilters, setPage],
  );

  const clearFilters = React.useCallback(() => {
    setFilters({});
    setPage(1);
  }, [setFilters, setPage]);

  const setSearch = React.useCallback(
    (value: string) => {
      setSearchState(value);
      setPage(1);
    },
    [setSearchState, setPage],
  );

  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);

  const isSelected = React.useCallback(
    (id: string) => selectedSet.has(id),
    [selectedSet],
  );

  const toggleRowSelection = React.useCallback(
    (id: string) => {
      setSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
      );
    },
    [setSelectedIds],
  );

  const toggleAllSelection = React.useCallback(
    (allIds: string[]) => {
      setSelectedIds((prev) => {
        const prevSet = new Set(prev);
        const allSelected =
          allIds.length > 0 && allIds.every((id) => prevSet.has(id));
        if (allSelected) {
          const allIdSet = new Set(allIds);
          return prev.filter((id) => !allIdSet.has(id));
        }
        const merged = new Set(prev);
        for (const id of allIds) merged.add(id);
        return Array.from(merged);
      });
    },
    [setSelectedIds],
  );

  const clearSelection = React.useCallback(() => {
    setSelectedIds([]);
  }, [setSelectedIds]);

  const ctx = React.useMemo(
    () => ({
      density: density ?? 'default',
      sort,
      toggleSort,
      filters,
      setFilter,
      clearFilters,
      search,
      setSearch,
      selectedIds,
      isSelected,
      toggleRowSelection,
      toggleAllSelection,
      clearSelection,
      page,
      pageSize,
      totalCount,
      totalPages,
      setPage,
    }),
    [
      density,
      sort,
      toggleSort,
      filters,
      setFilter,
      clearFilters,
      search,
      setSearch,
      selectedIds,
      isSelected,
      toggleRowSelection,
      toggleAllSelection,
      clearSelection,
      page,
      pageSize,
      totalCount,
      totalPages,
      setPage,
    ],
  );

  return (
    <DataTableContext.Provider value={ctx}>
      <div
        data-slot="data-table"
        data-density={density ?? 'default'}
        className={cn(dataTableVariants({ density }), className)}
        {...props}
      >
        {children}
      </div>
    </DataTableContext.Provider>
  );
}

/** Scrollable bordered card frame around `DataTableContent`. */
export function DataTableContainer({
  className,
  ...props
}: DataTableContainerProps) {
  return (
    <div
      data-slot="data-table-container"
      className={cn(
        'relative w-full overflow-x-auto rounded-[var(--radius-xl,14px)] border border-[var(--hairline,var(--border))] bg-[var(--surface-panel,var(--card))] shadow-[var(--elevation-raised)]',
        className,
      )}
      {...props}
    />
  );
}

/** Semantic `<table>` element for `DataTable`. */
export function DataTableContent({
  className,
  ...props
}: DataTableContentProps) {
  return (
    <table
      data-slot="data-table-content"
      className={cn('w-full caption-bottom text-sm', className)}
      {...props}
    />
  );
}

/** Sticky table header region. */
export function DataTableHeader({
  className,
  sticky = true,
  ...props
}: DataTableHeaderProps) {
  return (
    <thead
      data-slot="data-table-header"
      data-sticky={sticky ? 'true' : undefined}
      className={cn(
        'bg-[var(--surface-tray,var(--surface-subtle))]/75 [&_tr]:border-b [&_tr]:border-[var(--hairline,var(--border))]',
        sticky && 'sticky top-0 z-10',
        className,
      )}
      {...props}
    />
  );
}

/** Table body region. */
export function DataTableBody({ className, ...props }: DataTableBodyProps) {
  return (
    <tbody
      data-slot="data-table-body"
      className={cn('[&_tr:last-child]:border-0', className)}
      {...props}
    />
  );
}

/** Table footer region. */
export function DataTableFooter({ className, ...props }: DataTableFooterProps) {
  return (
    <tfoot
      data-slot="data-table-footer"
      className={cn(
        'border-t border-border bg-[var(--surface-subtle)] font-medium [&>tr]:last:border-b-0',
        className,
      )}
      {...props}
    />
  );
}

/** Table row highlighting selection state when `rowId` matches `DataTable` context. */
export function DataTableRow({
  className,
  interactive = true,
  rowId,
  ...props
}: DataTableRowProps) {
  const ctx = React.useContext(DataTableContext);
  const selected = rowId && ctx ? ctx.isSelected(rowId) : false;

  return (
    <tr
      data-slot="data-table-row"
      data-state={selected ? 'selected' : undefined}
      className={cn(dataTableRowVariants({ interactive }), className)}
      {...props}
    />
  );
}

/** Table column header supporting sortable click controls and `aria-sort` announcements. */
export function DataTableHead({
  className,
  numeric = false,
  sortKey,
  scope = 'col',
  children,
  ...props
}: DataTableHeadProps) {
  const ctx = React.useContext(DataTableContext);
  const isSortable = Boolean(sortKey && ctx);
  const activeSort =
    sortKey && ctx?.sort?.key === sortKey ? ctx.sort.direction : null;
  const ariaSort = isSortable
    ? activeSort === 'asc'
      ? 'ascending'
      : activeSort === 'desc'
        ? 'descending'
        : 'none'
    : undefined;

  return (
    <th
      data-slot="data-table-head"
      data-numeric={numeric ? 'true' : undefined}
      scope={scope}
      aria-sort={ariaSort}
      className={cn(dataTableHeadVariants({ numeric }), className)}
      {...props}
    >
      {isSortable && sortKey && ctx ? (
        <button
          type="button"
          onClick={() => ctx.toggleSort(sortKey)}
          className={cn(
            '-ml-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-inherit transition-colors hover:bg-[var(--surface-panel,var(--card))] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            activeSort && 'text-foreground',
            numeric && 'mr-0 -mr-1.5 ml-0 flex-row-reverse',
          )}
        >
          <span>{children}</span>
          {activeSort === 'asc' ? (
            <ChevronUpIcon
              className="size-3.5 text-[var(--accent-primary,var(--primary))]"
              aria-hidden="true"
            />
          ) : activeSort === 'desc' ? (
            <ChevronDownIcon
              className="size-3.5 text-[var(--accent-primary,var(--primary))]"
              aria-hidden="true"
            />
          ) : (
            <ChevronsUpDownIcon
              className="size-3.5 opacity-45"
              aria-hidden="true"
            />
          )}
        </button>
      ) : (
        children
      )}
    </th>
  );
}

/** Table data cell with optional tabular-monospace numeric alignment. */
export function DataTableCell({
  className,
  numeric = false,
  ...props
}: DataTableCellProps) {
  return (
    <td
      data-slot="data-table-cell"
      data-numeric={numeric ? 'true' : undefined}
      className={cn(
        'px-3.5 py-2.5 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]',
        numeric &&
          'text-right font-mono [font-variant-numeric:tabular-nums_slashed-zero]',
        className,
      )}
      {...props}
    />
  );
}

/** Accessible caption for `DataTable`. */
export function DataTableCaption({
  className,
  ...props
}: DataTableCaptionProps) {
  return (
    <caption
      data-slot="data-table-caption"
      className={cn('px-3.5 py-3 text-xs text-muted-foreground', className)}
      {...props}
    />
  );
}
