import type { Meta, StoryObj } from '@storybook/react-vite';
import { CheckIcon, EyeIcon, Trash2Icon } from 'lucide-react';
import { Badge } from './badge';
import { SwipeableList } from './swipeable-list';

const meta: Meta<typeof SwipeableList> = {
  title: 'Core/SwipeableList',
  component: SwipeableList,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof SwipeableList>;

export const Default: Story = {
  render: () => (
    <div className="max-w-lg">
      <SwipeableList
        items={[
          {
            id: 'cse-311',
            title: 'CSE 311-01 · Syllabus v2',
            description: 'Database Systems · 2026 Fall',
            meta: <Badge variant="warning">Draft</Badge>,
            rightActions: [
              {
                id: 'inspect',
                label: 'Inspect syllabus',
                icon: <EyeIcon className="size-4" />,
                tone: 'primary',
              },
              {
                id: 'approve',
                label: 'Approve syllabus',
                icon: <CheckIcon className="size-4" />,
                tone: 'success',
              },
            ],
            leftActions: [
              {
                id: 'archive',
                label: 'Archive draft',
                icon: <Trash2Icon className="size-4" />,
                tone: 'danger',
              },
            ],
          },
          {
            id: 'cse-204',
            title: 'CSE 204-02 · Syllabus v1',
            description: 'Algorithms & Complexity · 2026 Fall',
            meta: <Badge variant="success">Approved</Badge>,
            rightActions: [
              {
                id: 'inspect',
                label: 'Inspect syllabus',
                icon: <EyeIcon className="size-4" />,
                tone: 'primary',
              },
            ],
          },
        ]}
      />
    </div>
  ),
};
