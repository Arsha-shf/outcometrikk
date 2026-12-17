import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CheckIcon, Trash2Icon } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { SwipeableList } from '../index';

describe('SwipeableList', () => {
  it('renders rows, reveals right actions via keyboard stand-in, and fires action callbacks', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const onSelect = vi.fn();

    render(
      <SwipeableList
        items={[
          {
            id: 'syl-1',
            title: 'CSE 311',
            description: 'Database Systems · v2',
            onSelect,
            rightActions: [
              {
                id: 'approve',
                label: 'Approve syllabus',
                icon: <CheckIcon />,
                tone: 'success',
                onClick: onApprove,
              },
            ],
            leftActions: [
              {
                id: 'archive',
                label: 'Archive draft',
                icon: <Trash2Icon />,
                tone: 'danger',
              },
            ],
          },
        ]}
      />,
    );

    await user.click(screen.getByText('CSE 311'));
    expect(onSelect).toHaveBeenCalledTimes(1);

    const actionsToggle = screen.getByRole('button', {
      name: 'Actions for CSE 311',
    });
    await user.click(actionsToggle);

    const approveBtn = screen.getByRole('button', {
      name: 'Approve syllabus',
    });
    expect(approveBtn).toHaveAttribute('tabindex', '0');

    await user.click(approveBtn);
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(actionsToggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('supports controlled open value and skips action controls on disabled rows', () => {
    render(
      <SwipeableList
        value={{ id: 'row-1', side: 'right' }}
        items={[
          {
            id: 'row-1',
            title: 'Active row',
            rightActions: [{ id: 'act', label: 'Act', icon: <CheckIcon /> }],
          },
          {
            id: 'row-2',
            title: 'Disabled row',
            disabled: true,
            rightActions: [{ id: 'act2', label: 'Act2', icon: <CheckIcon /> }],
          },
        ]}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Actions for Active row' }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.queryByRole('button', { name: 'Actions for Disabled row' }),
    ).not.toBeInTheDocument();
  });
});
