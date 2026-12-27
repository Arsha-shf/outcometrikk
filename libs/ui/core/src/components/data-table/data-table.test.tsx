import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableContainer,
  DataTableContent,
  DataTableEmpty,
  DataTableHead,
  DataTableHeader,
  DataTablePagination,
  DataTableRow,
  DataTableSearch,
  DataTableSelectAll,
  DataTableSelectRow,
  DataTableToolbar,
  paginateDataRows,
  sortDataRows,
  type DataTableSort,
} from './index';

interface Row {
  id: string;
  code: string;
  score: number;
}

const ROWS: Row[] = [
  { id: '1', code: 'PO2', score: 78.5 },
  { id: '2', code: 'PO1', score: 91.2 },
  { id: '3', code: 'PO3', score: 64.0 },
];

function InteractiveTable({
  onSelectedIdsChange,
  pageSize = 10,
}: {
  onSelectedIdsChange?: (ids: string[]) => void;
  pageSize?: number;
}) {
  const [sort, setSort] = React.useState<DataTableSort | null>(null);
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);

  const filtered = ROWS.filter((row) =>
    row.code.toLowerCase().includes(search.toLowerCase()),
  );
  const sorted = sortDataRows(filtered, sort, {
    code: (r) => r.code,
    score: (r) => r.score,
  });
  const paged = paginateDataRows(sorted, page, pageSize);

  return (
    <DataTable
      sort={sort}
      onSortChange={setSort}
      search={search}
      onSearchChange={setSearch}
      page={page}
      pageSize={pageSize}
      totalCount={sorted.length}
      onPageChange={setPage}
      onSelectedIdsChange={onSelectedIdsChange}
    >
      <DataTableToolbar>
        <DataTableSearch label="Search outcomes" />
      </DataTableToolbar>
      <DataTableContainer>
        <DataTableContent>
          <DataTableHeader>
            <DataTableRow interactive={false}>
              <DataTableHead>
                <DataTableSelectAll rowIds={paged.map((r) => r.id)} />
              </DataTableHead>
              <DataTableHead sortKey="code">Outcome</DataTableHead>
              <DataTableHead sortKey="score" numeric>
                Score
              </DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {paged.length === 0 ? (
              <DataTableEmpty colSpan={3}>No matching outcomes</DataTableEmpty>
            ) : (
              paged.map((row) => (
                <DataTableRow key={row.id} rowId={row.id}>
                  <DataTableCell>
                    <DataTableSelectRow
                      rowId={row.id}
                      label={`Select ${row.code}`}
                    />
                  </DataTableCell>
                  <DataTableCell>{row.code}</DataTableCell>
                  <DataTableCell numeric>{row.score.toFixed(1)}</DataTableCell>
                </DataTableRow>
              ))
            )}
          </DataTableBody>
        </DataTableContent>
      </DataTableContainer>
      <DataTablePagination itemLabel="outcomes" />
    </DataTable>
  );
}

describe('DataTable', () => {
  it('cycles sorting asc -> desc -> none and updates aria-sort', async () => {
    const user = userEvent.setup();
    render(<InteractiveTable />);

    const outcomeHeader = screen.getByRole('columnheader', { name: 'Outcome' });
    expect(outcomeHeader).toHaveAttribute('aria-sort', 'none');

    const sortBtn = screen.getByRole('button', { name: 'Outcome' });
    await user.click(sortBtn);
    expect(outcomeHeader).toHaveAttribute('aria-sort', 'ascending');

    const rowsAsc = screen.getAllByRole('row').slice(1);
    expect(rowsAsc[0]).toHaveTextContent('PO1');

    await user.click(sortBtn);
    expect(outcomeHeader).toHaveAttribute('aria-sort', 'descending');
    const rowsDesc = screen.getAllByRole('row').slice(1);
    expect(rowsDesc[0]).toHaveTextContent('PO3');

    await user.click(sortBtn);
    expect(outcomeHeader).toHaveAttribute('aria-sort', 'none');
  });

  it('filters rows, renders empty state, and clears search', async () => {
    const user = userEvent.setup();
    render(<InteractiveTable />);

    const search = screen.getByRole('searchbox', { name: 'Search outcomes' });
    await user.type(search, 'PO99');
    expect(screen.getByText('No matching outcomes')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('PO1')).toBeInTheDocument();
  });

  it('supports row selection and select-all toggle', async () => {
    const user = userEvent.setup();
    const onSelection = vi.fn();
    render(<InteractiveTable onSelectedIdsChange={onSelection} />);

    await user.click(screen.getByRole('checkbox', { name: 'Select PO1' }));
    expect(onSelection).toHaveBeenLastCalledWith(['2']);

    const selectAll = screen.getByRole('checkbox', {
      name: 'Select all rows',
    }) as HTMLInputElement;
    expect(selectAll.indeterminate).toBe(true);

    await user.click(selectAll);
    expect(onSelection).toHaveBeenLastCalledWith(['2', '1', '3']);
    expect(selectAll.checked).toBe(true);
  });

  it('paginates rows via Previous and Next controls', async () => {
    const user = userEvent.setup();
    render(<InteractiveTable pageSize={2} />);

    expect(screen.getByText('Showing 1–2 of 3 outcomes')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Previous page' }),
    ).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Showing 3–3 of 3 outcomes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });
});

it('steps back to the last page when the rows shrink', () => {
  const onPageChange = vi.fn();
  render(
    <DataTable
      page={3}
      pageSize={10}
      totalCount={12}
      onPageChange={onPageChange}
    >
      <DataTablePagination />
    </DataTable>,
  );
  expect(onPageChange).toHaveBeenCalledWith(2);
});
