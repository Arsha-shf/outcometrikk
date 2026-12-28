'use client';

import { useMemo, type Key, type ReactNode } from 'react';
import {
  DataTable,
  DataTableContainer,
  DataTableContent,
  DataTableCaption,
  DataTableHeader,
  DataTableHead,
  DataTableRow,
  DataTableBody,
  DataTableCell,
} from './data-table';
import {
  DataTableSearch,
  DataTableFilter,
  DataTableClearFilters,
  DataTablePagination,
  DataTableEmpty,
  DataTableToolbar,
} from './data-table-controls';
import { useDataTableRows } from './use-data-table-rows';
import type { DataTableFilterOption, DataTableSort } from './data-table.types';

export interface RecordTableColumn<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  value?: (row: T) => string | number | null | undefined;
  numeric?: boolean;
  rowHeader?: boolean;
}

export interface RecordTableFilter<T> {
  key: string;
  label: string;
  value: (row: T) => string | readonly string[];
  options?: readonly DataTableFilterOption[];
}

export interface RecordDataTableProps<T> {
  rows: readonly T[];
  columns: readonly RecordTableColumn<T>[];
  getRowId: (row: T) => Key;
  getSearchText: (row: T) => string;
  filters?: readonly RecordTableFilter<T>[];
  itemLabel: string;
  caption?: ReactNode;
  searchLabel?: string;
  defaultSearch?: string;
  defaultSort?: DataTableSort;
  toolbar?: ReactNode;
  emptyMessage?: ReactNode;
  pageSize?: number;
  /** For short lists: no search, filters or paging, only the sortable table. */
  simple?: boolean;
}

function filterOptions<T>(rows: readonly T[], filter: RecordTableFilter<T>) {
  if (filter.options) return filter.options;
  const values = new Set(
    rows.flatMap((row) => {
      const value = filter.value(row);
      return typeof value === 'string' ? [value] : [...value];
    }),
  );
  return [...values]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, label: value }));
}

function RecordTableContent<T>({
  rows,
  columns,
  filters,
  getSearchText,
  getRowId,
  itemLabel,
  caption,
  searchLabel,
  toolbar,
  emptyMessage,
  simple = false,
}: RecordDataTableProps<T>) {
  const sortAccessors = useMemo(
    () =>
      Object.fromEntries(
        columns.flatMap((column) =>
          column.value ? [[column.key, column.value] as const] : [],
        ),
      ),
    [columns],
  );
  const filterAccessors = useMemo(
    () =>
      Object.fromEntries(
        (filters ?? []).map((filter) => [filter.key, filter.value]),
      ),
    [filters],
  );
  const facets = useMemo(
    () =>
      filters?.map((filter) => ({
        ...filter,
        options: filterOptions(rows, filter),
      })),
    [rows, filters],
  );
  const model = useDataTableRows({
    rows,
    getSearchText,
    sortAccessors,
    filterAccessors,
  });
  const search = searchLabel ?? `Search ${itemLabel}`;
  return (
    <>
      {!simple && (
        <DataTableToolbar className="justify-start gap-2">
          <DataTableSearch label={search} placeholder={search} />
          {facets?.map((filter) => (
            <DataTableFilter
              key={filter.key}
              filterKey={filter.key}
              label={filter.label}
              allLabel={`${filter.label}: All`}
              options={filter.options}
            />
          ))}
          <DataTableClearFilters />
          {toolbar}
        </DataTableToolbar>
      )}
      <DataTableContainer>
        <DataTableContent>
          {/* Names the table for screen readers; the heading above says it on screen. */}
          {caption && (
            <DataTableCaption className="sr-only">{caption}</DataTableCaption>
          )}
          <DataTableHeader>
            <DataTableRow interactive={false}>
              {columns.map((column) => (
                <DataTableHead
                  key={column.key}
                  scope="col"
                  numeric={column.numeric}
                  sortKey={column.value ? column.key : undefined}
                >
                  {column.header}
                </DataTableHead>
              ))}
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {model.rows.length === 0 ? (
              <DataTableEmpty colSpan={columns.length}>
                {emptyMessage ?? `No matching ${itemLabel}.`}
              </DataTableEmpty>
            ) : (
              model.rows.map((row) => (
                <DataTableRow key={getRowId(row)}>
                  {columns.map((column) =>
                    column.rowHeader ? (
                      <th
                        key={column.key}
                        scope="row"
                        className="px-3.5 text-left font-medium"
                      >
                        {column.cell(row)}
                      </th>
                    ) : (
                      <DataTableCell key={column.key} numeric={column.numeric}>
                        {column.cell(row)}
                      </DataTableCell>
                    ),
                  )}
                </DataTableRow>
              ))
            )}
          </DataTableBody>
        </DataTableContent>
      </DataTableContainer>
      {!simple && (
        <DataTablePagination
          itemLabel={itemLabel}
          totalCount={model.totalCount}
          page={model.page}
        />
      )}
    </>
  );
}

/** Client-side record lists share one toolbar, row model, semantic table and pager. */
export function RecordDataTable<T>(props: RecordDataTableProps<T>) {
  return (
    <DataTable
      density="compact"
      defaultSort={props.defaultSort}
      defaultSearch={props.defaultSearch}
      pageSize={props.simple ? Math.max(props.rows.length, 1) : props.pageSize}
    >
      <RecordTableContent {...props} />
    </DataTable>
  );
}
