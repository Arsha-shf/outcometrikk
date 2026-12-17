import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button, ButtonGroup } from './index';

describe('Button', () => {
  it('renders variants and forwards native button props', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <Button variant="outline" size="sm" onClick={onClick}>
        Save draft
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Save draft' });
    expect(button).toHaveAttribute('data-slot', 'button');
    expect(button).toHaveAttribute('data-variant', 'outline');
    expect(button).toHaveAttribute('data-size', 'sm');

    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('prevents activation when disabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <Button disabled onClick={onClick}>
        Locked
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Locked' });
    expect(button).toBeDisabled();
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('supports polymorphic rendering via asChild', () => {
    render(
      <Button asChild variant="secondary">
        <a href="/coordinator/analytics">Open analytics</a>
      </Button>,
    );

    const link = screen.getByRole('link', { name: 'Open analytics' });
    expect(link).toHaveAttribute('href', '/coordinator/analytics');
    expect(link).toHaveAttribute('data-slot', 'button');
    expect(link).toHaveAttribute('data-variant', 'secondary');
  });

  it('renders ButtonGroup with accessible group role and orientation', () => {
    render(
      <ButtonGroup aria-label="View mode">
        <Button variant="outline">Overview</Button>
        <Button variant="outline">Trends</Button>
      </ButtonGroup>,
    );

    const group = screen.getByRole('group', { name: 'View mode' });
    expect(group).toHaveAttribute('data-orientation', 'horizontal');
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });
});
