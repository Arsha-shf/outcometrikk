import type * as React from 'react';
import type { VariantProps } from 'class-variance-authority';
import type {
  dataTableHeadVariants,
  dataTableRowVariants,
  dataTableVariants,
} from './data-table.variants';

export type SortDirection = 'asc' | 'desc';

export interface DataTableSort {
  key: string;
  direction: SortDirection;
}

export type DataTableDensity = NonNullable<
  VariantProps<typeof dataTableVariants>['density']
>;

export interface DataTableContextValue {
  density: DataTableDensity;
  sort: DataTableSort | null;
  toggleSort: (key: string) => void;
  search: string;
  setSearch: (value: string) => void;
  selectedIds: string[];
  isSelected: (id: string) => boolean;
  toggleRowSelection: (id: string) => void;
  toggleAllSelection: (allIds: string[]) => void;
  clearSelection: () => void;
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  setPage: (page: number) => void;
}

export interface DataTableProps
  extends React.ComponentProps<'div'>, VariantProps<typeof dataTableVariants> {
  sort?: DataTableSort | null;
  defaultSort?: DataTableSort | null;
  onSortChange?: (sort: DataTableSort | null) => void;
  search?: string;
  defaultSearch?: string;
  onSearchChange?: (search: string) => void;
  selectedIds?: string[];
  defaultSelectedIds?: string[];
  onSelectedIdsChange?: (ids: string[]) => void;
  page?: number;
  defaultPage?: number;
  pageSize?: number;
  totalCount?: number;
  onPageChange?: (page: number) => void;
}

export type DataTableToolbarProps = React.ComponentProps<'div'>;

export interface DataTableSearchProps extends Omit<
  React.ComponentProps<'input'>,
  'value' | 'onChange'
> {
  label?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  clearable?: boolean;
}

export type DataTableContainerProps = React.ComponentProps<'div'>;

export type DataTableContentProps = React.ComponentProps<'table'>;

export interface DataTableHeaderProps extends React.ComponentProps<'thead'> {
  sticky?: boolean;
}

export type DataTableBodyProps = React.ComponentProps<'tbody'>;

export type DataTableFooterProps = React.ComponentProps<'tfoot'>;

export interface DataTableRowProps
  extends
    React.ComponentProps<'tr'>,
    VariantProps<typeof dataTableRowVariants> {
  rowId?: string;
}

export interface DataTableHeadProps
  extends
    React.ComponentProps<'th'>,
    VariantProps<typeof dataTableHeadVariants> {
  sortKey?: string;
}

export interface DataTableCellProps extends React.ComponentProps<'td'> {
  numeric?: boolean;
}

export type DataTableCaptionProps = React.ComponentProps<'caption'>;

export interface DataTableSelectAllProps extends Omit<
  React.ComponentProps<'input'>,
  'type' | 'checked' | 'onChange'
> {
  rowIds: string[];
  label?: string;
}

export interface DataTableSelectRowProps extends Omit<
  React.ComponentProps<'input'>,
  'type' | 'checked' | 'onChange'
> {
  rowId: string;
  label?: string;
}

export interface DataTableEmptyProps extends React.ComponentProps<'tr'> {
  colSpan: number;
}

export interface DataTablePaginationProps extends React.ComponentProps<'div'> {
  itemLabel?: string;
}
