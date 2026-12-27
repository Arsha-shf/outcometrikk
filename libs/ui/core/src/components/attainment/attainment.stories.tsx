import { AttainmentChart } from './attainment-chart';
import {
  BandDistributionChart,
  GradeDistributionChart,
} from './distribution-charts';

export default { title: 'Charts/Attainment' };

const counts = { '<50': 3, '50-69.9': 8, '70-84.9': 14, '85-100': 6 };

export const Attainment = {
  render: () => (
    <AttainmentChart
      label="Program outcome attainment"
      threshold={60}
      sortable
      rows={[
        {
          id: '1',
          code: 'PO1',
          label: 'Engineering knowledge',
          value: 74.2,
          display: '74.2',
          coverage: '90.9% coverage',
          previous: { value: 68, display: '68.0', label: 'Series v1' },
          detail: 'Evidence goes here.',
        },
        { id: '2', code: 'PO2', value: 54.2, display: '54.2' },
        { id: '3', code: 'PO3', value: 0, display: '0.0' },
        { id: '4', code: 'PO4', value: null, display: '' },
      ]}
    />
  ),
};

export const Bands = {
  render: () => (
    <BandDistributionChart
      label="Students per band"
      rows={[{ id: '1', code: 'PO1', counts }]}
    />
  ),
};

export const Grades = {
  render: () => (
    <GradeDistributionChart
      label="Midterm"
      counts={counts}
      excluded={[{ label: 'Absent', count: 2 }]}
    />
  ),
};
