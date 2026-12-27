import type { Meta, StoryObj } from '@storybook/react-vite';
import { FilterSummary } from './filter-summary';

const meta: Meta<typeof FilterSummary> = {
  title: 'Core/FilterSummary',
  component: FilterSummary,
  tags: ['autodocs'],
  args: { shown: 3, total: 12, itemLabel: 'courses', onClear: () => undefined },
};

export default meta;
type Story = StoryObj<typeof FilterSummary>;

export const Filtered: Story = {};
