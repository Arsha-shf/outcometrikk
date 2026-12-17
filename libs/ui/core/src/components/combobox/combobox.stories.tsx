import type { Meta, StoryObj } from '@storybook/react-vite';
import { MultiSelectCombobox } from './index';

const meta: Meta<typeof MultiSelectCombobox> = {
  title: 'Core/Combobox',
  component: MultiSelectCombobox,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof MultiSelectCombobox>;

export const MultiSelect: Story = {
  render: () => (
    <div className="max-w-sm">
      <MultiSelectCombobox
        id="story-caps"
        label="Capabilities"
        defaultValue={['outcomes.view']}
        options={[
          { value: 'grades.export', label: 'grades.export' },
          { value: 'grades.release', label: 'grades.release' },
          { value: 'outcomes.view', label: 'outcomes.view' },
          { value: 'syllabi.approve', label: 'syllabi.approve' },
        ]}
      />
    </div>
  ),
};
