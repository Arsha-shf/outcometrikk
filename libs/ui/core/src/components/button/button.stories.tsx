import type { Meta, StoryObj } from '@storybook/react-vite';
import { ArrowRightIcon, CheckIcon, Trash2Icon } from 'lucide-react';
import { Button, ButtonGroup } from './index';

const meta: Meta<typeof Button> = {
  title: 'Core/Button',
  component: Button,
  tags: ['autodocs'],
  argTypes: {
    variant: {
      control: 'select',
      options: [
        'default',
        'secondary',
        'outline',
        'ghost',
        'destructive',
        'link',
      ],
    },
    size: {
      control: 'select',
      options: ['xs', 'sm', 'default', 'lg', 'icon-xs', 'icon', 'icon-lg'],
    },
    effect: {
      control: 'select',
      options: ['none', 'shine'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Default: Story = {
  args: {
    children: 'Publish snapshot',
    variant: 'default',
    size: 'default',
  },
};

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="default">Default</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="destructive">
        <Trash2Icon />
        Revoke
      </Button>
      <Button variant="link">Learn more</Button>
      <Button variant="default" effect="shine">
        <CheckIcon />
        Seal series
        <ArrowRightIcon />
      </Button>
    </div>
  ),
};

export const Group: Story = {
  render: () => (
    <ButtonGroup aria-label="Period selector">
      <Button variant="outline" size="sm">
        Fall 2025
      </Button>
      <Button variant="outline" size="sm">
        Spring 2026
      </Button>
      <Button variant="outline" size="sm">
        Summer 2026
      </Button>
    </ButtonGroup>
  ),
};
