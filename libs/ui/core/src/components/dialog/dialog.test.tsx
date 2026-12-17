import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './index';

describe('Dialog', () => {
  it('supports uncontrolled open/close, accessible linking, Escape dismissal, and focus return', async () => {
    const user = userEvent.setup();

    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Open settings</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publication lock</DialogTitle>
            <DialogDescription>
              Confirm before sealing the calculation run.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter showCloseButton />
        </DialogContent>
      </Dialog>,
    );

    const trigger = screen.getByRole('button', { name: 'Open settings' });
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Publication lock' });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription(
      'Confirm before sealing the calculation run.',
    );

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('supports controlled state and drawer variants', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();

    function ControlledDrawer() {
      const [open, setOpen] = React.useState(true);
      return (
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            onOpenChange(next);
          }}
        >
          <DialogContent variant="drawer-right" showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>Traceability details</DialogTitle>
              <DialogDescription>Row breakdown</DialogDescription>
            </DialogHeader>
            <DialogClose asChild>
              <Button variant="outline">Dismiss</Button>
            </DialogClose>
          </DialogContent>
        </Dialog>
      );
    }

    render(<ControlledDrawer />);
    const dialog = screen.getByRole('dialog', { name: 'Traceability details' });
    expect(dialog).toHaveAttribute('data-variant', 'drawer-right');

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
