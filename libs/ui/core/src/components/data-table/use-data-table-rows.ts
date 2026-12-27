'use client';

import * as React from 'react';
import { useDataTable } from './data-table.context';
import { filterDataRows, paginateDataRows, sortDataRows } from './data-table-helpers';
import type { DataTableRowsOptions, DataTableRowsResult } from './data-table.types';

export function useDataTableRows<T>({
  rows,
  getSearchText,
  sortAccessors,
  filterAccessors,
}: DataTableRowsOptions<T>): DataTableRowsResult<T> {
  const { search, sort, filters, page, pageSize } = useDataTable();
  const filteredRows = React.useMemo(
    () => filterDataRows(rows, search, getSearchText, filters, filterAccessors ?? {}),
    [rows, search, getSearchText, filters, filterAccessors],
  );
  const sortedRows = React.useMemo(
    () => sortDataRows(filteredRows, sort, sortAccessors ?? {}),
    [filteredRows, sort, sortAccessors],
  );
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / Math.max(1, pageSize)));
  const currentPage = Math.min(page, totalPages);
  return {
    rows: paginateDataRows(sortedRows, currentPage, pageSize),
    filteredRows: sortedRows,
    totalCount: sortedRows.length,
    page: currentPage,
  };
}
