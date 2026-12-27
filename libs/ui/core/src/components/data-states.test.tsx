import * as React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorState, TableSkeleton } from './data-states';
import { QueryState } from './query-state';

afterEach(cleanup);

describe('data states', () => {
  it('retries from the error state', async () => {
    const onRetry = vi.fn();
    render(<ErrorState title="Failed" message="Timeout" onRetry={onRetry} />);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('retries the query from the default QueryState error', async () => {
    const refetch = vi.fn();
    render(
      <QueryState
        query={{
          data: undefined,
          isPending: false,
          isError: true,
          error: new Error('Timeout'),
          refetch,
        }}
      >
        <QueryState.Error />
      </QueryState>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('announces what is loading', () => {
    render(<TableSkeleton label="Loading courses" />);
    expect(screen.getByRole('status').textContent).toBe('Loading courses');
  });
});
