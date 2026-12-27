import * as React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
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

interface DemoRow {
  id: string;
  code: string;
  title: string;
  students: number;
  attainment: number;
}

const DEMO_ROWS: DemoRow[] = [
  {
    id: 'po1',
    code: 'PO1',
    title: 'Engineering Problem Solving',
    students: 124,
    attainment: 84.2,
  },
  {
    id: 'po2',
    code: 'PO2',
    title: 'Engineering Design',
    students: 124,
    attainment: 79.6,
  },
  {
    id: 'po3',
    code: 'PO3',
    title: 'Effective Communication',
    students: 118,
    attainment: 88.1,
  },
  {
    id: 'po4',
    code: 'PO4',
    title: 'Ethics & Responsibility',
    students: 120,
    attainment: 91.4,
  },
];

function DemoTableStory() {
  const [sort, setSort] = React.useState<DataTableSort | null>({
    key: 'code',
    direction: 'asc',
  });
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);

  const filtered = DEMO_ROWS.filter(
    (row) =>
      row.code.toLowerCase().includes(search.toLowerCase()) ||
      row.title.toLowerCase().includes(search.toLowerCase()),
  );
  const sorted = sortDataRows(filtered, sort, {
    code: (r) => r.code,
    students: (r) => r.students,
    attainment: (r) => r.attainment,
  });
  const paged = paginateDataRows(sorted, page, 3);

  return (
    <DataTable
      sort={sort}
      onSortChange={setSort}
      search={search}
      onSearchChange={setSearch}
      page={page}
      pageSize={3}
      totalCount={sorted.length}
      onPageChange={setPage}
    >
      <DataTableToolbar>
        <DataTableSearch
          label="Search Program Outcomes"
          placeholder="Filter PO code or title…"
        />
      </DataTableToolbar>
      <DataTableContainer>
        <DataTableContent>
          <DataTableHeader>
            <DataTableRow interactive={false}>
              <DataTableHead>
                <DataTableSelectAll rowIds={paged.map((r) => r.id)} />
              </DataTableHead>
              <DataTableHead sortKey="code">Outcome</DataTableHead>
              <DataTableHead>Title</DataTableHead>
              <DataTableHead sortKey="students" numeric>
                Students
              </DataTableHead>
              <DataTableHead sortKey="attainment" numeric>
                Attainment (%)
              </DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {paged.length === 0 ? (
              <DataTableEmpty colSpan={5}>
                No Program Outcomes match your filter.
              </DataTableEmpty>
            ) : (
              paged.map((row) => (
                <DataTableRow key={row.id} rowId={row.id}>
                  <DataTableCell>
                    <DataTableSelectRow
                      rowId={row.id}
                      label={`Select ${row.code}`}
                    />
                  </DataTableCell>
                  <DataTableCell className="font-medium">
                    {row.code}
                  </DataTableCell>
                  <DataTableCell>{row.title}</DataTableCell>
                  <DataTableCell numeric>{row.students}</DataTableCell>
                  <DataTableCell numeric>
                    {row.attainment.toFixed(1)}%
                  </DataTableCell>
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

const meta: Meta<typeof DataTable> = {
  title: 'Core/DataTable',
  component: DataTable,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof DataTable>;

export const Interactive: Story = {
  render: () => <DemoTableStory />,
};

export const NoMatches: Story = {
  render: () => (
    <DataTable>
      <DataTableContainer>
        <DataTableContent aria-label="Outcomes">
          <DataTableBody>
            <DataTableEmpty colSpan={1}>
              No outcomes match these filters.
            </DataTableEmpty>
          </DataTableBody>
        </DataTableContent>
      </DataTableContainer>
    </DataTable>
  ),
};
