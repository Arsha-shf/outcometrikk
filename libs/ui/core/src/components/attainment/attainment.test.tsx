import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AttainmentChart, type AttainmentRow } from './attainment-chart';
import { GradeDistributionChart } from './distribution-charts';
import { bandOf, formatCoverage, toScore } from './scale';

const rows: AttainmentRow[] = [
  { id: '1', code: 'PO1', value: 80, display: '80.0', detail: 'CSE 214' },
  { id: '2', code: 'PO2', value: 0, display: '0.0' },
  { id: '3', code: 'PO3', value: null, display: '' },
];

describe('scale', () => {
  it('keeps missing values null and a measured zero zero', () => {
    expect(toScore(null)).toBeNull();
    expect(toScore('')).toBeNull();
    expect(toScore('0.0')).toBe(0);
  });

  it('bands on the same edges as the server', () => {
    expect([49.9, 50, 70, 85].map(bandOf)).toEqual([
      '<50',
      '50-69.9',
      '70-84.9',
      '85-100',
    ]);
    expect(formatCoverage('0.9091')).toBe('90.9%');
  });
});

describe('AttainmentChart', () => {
  it('names what is below target and never scores the unassessed', () => {
    render(<AttainmentChart label="Test" rows={rows} threshold={60} />);
    expect(screen.getByText('Below target: PO2.')).toBeDefined();
    expect(screen.getByText('— Not assessed')).toBeDefined();
  });

  it('puts the furthest below target first on request', async () => {
    render(
      <AttainmentChart label="Test" rows={rows} threshold={60} sortable />,
    );
    await userEvent.click(screen.getByText('Needs attention first'));
    expect(screen.getAllByRole('listitem')[0].textContent).toContain('PO2');
  });

  it('opens evidence in place and offers the same figures as a table', async () => {
    render(<AttainmentChart label="Test" rows={rows} threshold={60} />);
    await userEvent.click(screen.getByRole('button', { name: /^PO1:/ }));
    expect(screen.getByText('CSE 214')).toBeDefined();
    await userEvent.click(screen.getByText('Show as table'));
    const table = screen.getByRole('table');
    expect(within(table).getByText('80.0')).toBeDefined();
    expect(within(table).getByText('— Not assessed')).toBeDefined();
  });

  it('hands selection to the caller', async () => {
    const onSelect = vi.fn();
    render(
      <AttainmentChart
        label="Test"
        rows={rows}
        threshold={null}
        onSelect={onSelect}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /^PO2:/ }));
    expect(onSelect).toHaveBeenCalledWith('2', expect.anything());
  });
});

describe('GradeDistributionChart', () => {
  it('lists unscored records apart from the bands', () => {
    render(
      <GradeDistributionChart
        label="Midterm"
        counts={{ '<50': 1, '50-69.9': 0, '70-84.9': 2, '85-100': 0 }}
        excluded={[{ label: 'Absent', count: 2 }]}
      />,
    );
    expect(screen.getByText('3 scored, 2 absent.')).toBeDefined();
  });
});
