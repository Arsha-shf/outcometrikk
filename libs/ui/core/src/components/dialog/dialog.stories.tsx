import type { Meta, StoryObj } from '@storybook/react-vite';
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

const meta: Meta<typeof Dialog> = {
  title: 'Core/Dialog',
  component: Dialog,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof Dialog>;

export const Modal: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>Seal publication</Button>
      </DialogTrigger>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Seal immutable publication?</DialogTitle>
          <DialogDescription>
            Once sealed, Program Outcome scores are cryptographically hashed and
            frozen for accreditation audit.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button>Confirm &amp; seal</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

export const RightDrawer: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Open drawer</Button>
      </DialogTrigger>
      <DialogContent variant="drawer-right">
        <DialogHeader>
          <DialogTitle>LO → PO Traceability</DialogTitle>
          <DialogDescription>
            Inspect contributing assessments and course weights.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Drawer variant shares focus-trap and Escape handling via Radix Dialog.
        </p>
      </DialogContent>
    </Dialog>
  ),
};
