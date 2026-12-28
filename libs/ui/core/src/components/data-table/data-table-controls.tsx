'use client';

import * as React from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { Button } from '../button';
import { NativeSelect, NativeSelectOption } from '../native-select';
import { useDataTable } from './data-table.context';
import type {
  DataTableEmptyProps,
  DataTableFilterProps,
  DataTablePaginationProps,
  DataTableSearchProps,
  DataTableSelectAllProps,
  DataTableSelectRowProps,
  DataTableToolbarProps,
} from './data-table.types';

/** Flexible top toolbar slot for `DataTable` filters, search, and bulk actions. */
export function DataTableToolbar({
  className,
  ...props
}: DataTableToolbarProps) {
  return (
    <div
      data-slot="data-table-toolbar"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3',
        className,
      )}
      {...props}
    />
  );
}

/** Search input connected to `DataTable` search state with optional clear button. */
export function DataTableSearch({
  className,
  label = 'Search table',
  placeholder = 'Search…',
  value: valueProp,
  onValueChange,
  clearable = true,
  ...props
}: DataTableSearchProps) {
  const { search, setSearch } = useDataTable();
  const resolvedValue = valueProp !== undefined ? valueProp : search;
  const handleChange = onValueChange ?? setSearch;

  return (
    <div
      data-slot="data-table-search"
      className={cn('relative flex w-full items-center sm:max-w-72', className)}
    >
      <SearchIcon
        className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground"
        aria-hidden="true"
      />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={resolvedValue}
        onChange={(event) => handleChange(event.target.value)}
        className={cn(
          'h-8 w-full rounded-[var(--radius-input,6px)] border border-[var(--hairline,var(--input))] bg-[var(--surface-panel,var(--card))] pr-7 pl-8 text-xs text-foreground shadow-[var(--elevation-raised)] transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
        )}
        {...props}
      />
      {clearable && resolvedValue.length > 0 && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => handleChange('')}
          className="absolute right-2 rounded-[var(--radius-tag,4px)] p-1 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <XIcon className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function DataTableFilter({
  filterKey,
  label,
  options,
  allLabel = `All ${label.toLocaleLowerCase()}`,
  className,
  ...props
}: DataTableFilterProps) {
  const { filters, setFilter } = useDataTable();
  return (
    <div
      data-slot="data-table-filter"
      className={cn('max-w-full min-w-32', className)}
      {...props}
    >
      <NativeSelect
        size="sm"
        aria-label={label}
        value={filters[filterKey] ?? ''}
        onChange={(event) => setFilter(filterKey, event.target.value)}
      >
        <NativeSelectOption value="">{allLabel}</NativeSelectOption>
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

export function DataTableClearFilters({
  children = 'Reset filters',
  ...props
}: React.ComponentProps<'button'>) {
  const { filters, clearFilters } = useDataTable();
  if (!Object.values(filters).some(Boolean)) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      onClick={clearFilters}
      {...props}
    >
      {children}
    </Button>
  );
}

/** Select-all header checkbox supporting mixed indeterminate selection across pages. */
export function DataTableSelectAll({
  rowIds,
  label = 'Select all rows',
  className,
  ...props
}: DataTableSelectAllProps) {
  const { selectedIds, toggleAllSelection } = useDataTable();
  const ref = React.useRef<HTMLInputElement>(null);
  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedCount = rowIds.filter((id) => selectedSet.has(id)).length;
  const allSelected = rowIds.length > 0 && selectedCount === rowIds.length;
  const indeterminate = selectedCount > 0 && selectedCount < rowIds.length;

  React.useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      checked={allSelected}
      disabled={rowIds.length === 0}
      onChange={() => toggleAllSelection(rowIds)}
      className={cn(
        'size-4 rounded-[4px] border border-[var(--border-strong)] accent-primary focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
      {...props}
    />
  );
}

/** Per-row selection checkbox connected to `DataTable` selection state. */
export function DataTableSelectRow({
  rowId,
  label,
  className,
  ...props
}: DataTableSelectRowProps) {
  const { isSelected, toggleRowSelection } = useDataTable();

  return (
    <input
      type="checkbox"
      aria-label={label ?? `Select row ${rowId}`}
      checked={isSelected(rowId)}
      onChange={() => toggleRowSelection(rowId)}
      className={cn(
        'size-4 rounded-[4px] border border-[var(--border-strong)] accent-primary focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
      {...props}
    />
  );
}

/** Full-width table empty row wrapper. */
export function DataTableEmpty({
  colSpan,
  className,
  children,
  ...props
}: DataTableEmptyProps) {
  return (
    <tr data-slot="data-table-empty" className={className} {...props}>
      <td
        colSpan={colSpan}
        className="p-10 text-center text-sm text-muted-foreground"
      >
        {children}
      </td>
    </tr>
  );
}

/** Pagination footer bar connected to `DataTable` page and selection state. */
export function DataTablePagination({
  className,
  itemLabel = 'records',
  totalCount: totalCountProp,
  page: pageProp,
  ...props
}: DataTablePaginationProps) {
  const { page, pageSize, totalCount, setPage, selectedIds, clearSelection } =
    useDataTable();

  const resolvedTotalCount = totalCountProp ?? totalCount;
  const totalPages = Math.max(
    1,
    Math.ceil(resolvedTotalCount / Math.max(1, pageSize)),
  );
  const currentPage = Math.min(pageProp ?? page, totalPages);

  const start = resolvedTotalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(resolvedTotalCount, currentPage * pageSize);

  return (
    <div
      data-slot="data-table-pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 pt-0.5 text-xs text-muted-foreground',
        className,
      )}
      {...props}
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="tabular-mono">
          {resolvedTotalCount === 0
            ? `0 ${itemLabel}`
            : `Showing ${start}–${end} of ${resolvedTotalCount} ${itemLabel}`}
        </p>
        {selectedIds.length > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-primary)]">
            <span className="tabular-mono">{selectedIds.length} selected</span>
            <button
              type="button"
              onClick={clearSelection}
              className="rounded-full p-0.5 hover:bg-[var(--accent-primary)]/15 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
              aria-label="Clear row selection"
            >
              <XIcon className="size-3" aria-hidden="true" />
            </button>
          </span>
        )}
      </div>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={currentPage <= 1}
          onClick={() => setPage(Math.max(1, currentPage - 1))}
          aria-label="Previous page"
          className="h-7 px-2 text-xs"
        >
          <ChevronLeftIcon className="size-3.5" aria-hidden="true" />
          Previous
        </Button>
        <span className="tabular-mono rounded-md bg-[var(--surface-tray,var(--muted))]/75 px-2.5 py-1 text-[11px] font-medium text-foreground">
          Page {currentPage} of {totalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={currentPage >= totalPages}
          onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
          aria-label="Next page"
          className="h-7 px-2 text-xs"
        >
          Next
          <ChevronRightIcon className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
