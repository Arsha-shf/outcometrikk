import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { RecordDataTable } from './record-data-table';

it('filters by a derived facet, searches, orders numeric values and pages the result', async () => {
  const user = userEvent.setup();
  const rows = [
    { id: 1, team: 'A', score: 10 },
    { id: 2, team: 'B', score: 7 },
    { id: 3, team: 'A', score: 2 },
  ];
  render(
    <RecordDataTable
      rows={rows}
      itemLabel="scores"
      pageSize={1}
      getRowId={(row) => row.id}
      getSearchText={(row) => String(row.score)}
      filters={[{ key: 'team', label: 'Team', value: (row) => row.team }]}
      columns={[
        {
          key: 'score',
          header: 'Score',
          value: (row) => row.score,
          cell: (row) => row.score,
        },
      ]}
    />,
  );
  await user.selectOptions(screen.getByRole('combobox', { name: 'Team' }), 'A');
  await user.click(screen.getByRole('button', { name: 'Score' }));
  expect(within(screen.getByRole('table')).getByText('2')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Next page' }));
  expect(screen.getByRole('cell')).toHaveTextContent('10');
  await user.type(screen.getByRole('searchbox'), '7');
  expect(screen.getByText('No matching scores.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Reset filters' }));
  expect(screen.getByRole('cell')).toHaveTextContent('7');
});
