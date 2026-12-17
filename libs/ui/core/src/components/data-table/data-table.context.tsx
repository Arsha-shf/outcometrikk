'use client';

import { createContext, useContext } from 'react';
import type { DataTableContextValue } from './data-table.types';

export const DataTableContext = createContext<DataTableContextValue | null>(
  null,
);

/**
 * Reads the enclosing `DataTable` state and interaction handlers.
 */
export function useDataTable(): DataTableContextValue {
  const ctx = useContext(DataTableContext);
  if (!ctx) {
    throw new Error(
      'DataTable compound components must be rendered inside <DataTable>.',
    );
  }
  return ctx;
}
