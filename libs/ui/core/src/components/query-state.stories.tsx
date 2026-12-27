import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryState, type QueryLike } from './query-state';

const meta: Meta<typeof QueryState> = {
  title: 'Core/QueryState',
  component: QueryState,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof QueryState>;

function DemoView({ query }: { query: QueryLike<string[]> }) {
  return (
    <QueryState query={query} isEmpty={(items) => items.length === 0}>
      <QueryState.Loading label="Loading outcomes…" />
      <QueryState.Error title="Unable to load outcomes" />
      <QueryState.Empty>
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          No outcomes recorded yet.
        </p>
      </QueryState.Empty>
      <QueryState.Ready>
        {(items: string[]) => (
          <ul className="list-disc pl-5 text-sm">
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </QueryState.Ready>
    </QueryState>
  );
}

export const Ready: Story = {
  render: () => (
    <DemoView
      query={{
        data: ['PO1: Engineering Problem Solving', 'PO2: Engineering Design'],
        isPending: false,
        isError: false,
        error: null,
      }}
    />
  ),
};

export const Loading: Story = {
  render: () => (
    <DemoView
      query={{
        data: undefined,
        isPending: true,
        isError: false,
        error: null,
      }}
    />
  ),
};

export const ErrorState: Story = {
  render: () => (
    <DemoView
      query={{
        data: undefined,
        isPending: false,
        isError: true,
        error: new Error('Request timed out after 5000ms.'),
        refetch: () => undefined,
      }}
    />
  ),
};

export const EmptyState: Story = {
  render: () => (
    <DemoView
      query={{
        data: [],
        isPending: false,
        isError: false,
        error: null,
      }}
    />
  ),
};
