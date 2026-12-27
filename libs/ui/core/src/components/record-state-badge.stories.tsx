import type { Meta, StoryObj } from '@storybook/react-vite';
import { RecordStateBadge } from './record-state-badge';

const meta: Meta<typeof RecordStateBadge> = {
  title: 'Core/RecordStateBadge',
  component: RecordStateBadge,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof RecordStateBadge>;

export const AllStates: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <RecordStateBadge state="zero" />
      <RecordStateBadge state="absent" />
      <RecordStateBadge state="exempt" />
      <RecordStateBadge state="withdrawn" />
      <RecordStateBadge state="stale" />
      <RecordStateBadge state="not-assessed" />
    </div>
  ),
};

export const MeasuredValue: Story = { args: { state: 'zero', label: '0.0' } };
