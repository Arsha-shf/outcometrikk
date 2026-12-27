import type { Meta, StoryObj } from '@storybook/react-vite';
import { ErrorState, TableSkeleton } from './data-states';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from './empty';

const meta: Meta = { title: 'Core/DataStates', tags: ['autodocs'] };

export default meta;
type Story = StoryObj;

export const Loading: Story = {
  render: () => <TableSkeleton label="Loading courses" />,
};

export const Failed: Story = {
  render: () => (
    <ErrorState
      title="Unable to load courses"
      message="The server did not respond."
      onRetry={() => undefined}
    />
  ),
};

export const NothingYet: Story = {
  render: () => (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>No enrolled courses yet</EmptyTitle>
        <EmptyDescription>
          Courses appear here after you are added to a roster.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  ),
};
