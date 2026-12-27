import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './dialog';

const meta: Meta = { title: 'Core/Drawer' };

export default meta;

export const LongContent: StoryObj = {
  render: () => (
    <Dialog defaultOpen>
      <DialogContent variant="drawer-right">
        <DialogHeader>
          <DialogTitle>Evidence trace</DialogTitle>
          <DialogDescription>Scroll to the end.</DialogDescription>
        </DialogHeader>
        {Array.from({ length: 40 }, (_, row) => (
          <p key={row} className="text-sm">
            Evidence row {row + 1}
          </p>
        ))}
      </DialogContent>
    </Dialog>
  ),
};
