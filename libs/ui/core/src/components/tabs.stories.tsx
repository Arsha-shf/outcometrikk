import type { Meta, StoryObj } from '@storybook/react-vite';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';

const meta: Meta<typeof Tabs> = {
  title: 'Core/Tabs',
  component: Tabs,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof Tabs>;

export const TraySegmented: Story = {
  render: () => (
    <Tabs defaultValue="overview" className="max-w-md">
      <TabsList>
        <TabsTrigger value="overview">Overview &amp; distributions</TabsTrigger>
        <TabsTrigger value="trends">Chronological trends</TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="rounded-md border p-4">
        Overview analytics view
      </TabsContent>
      <TabsContent value="trends" className="rounded-md border p-4">
        Multi-term trend series view
      </TabsContent>
    </Tabs>
  ),
};

export const Underline: Story = {
  render: () => (
    <Tabs defaultValue="grades" className="max-w-md">
      <TabsList variant="line">
        <TabsTrigger value="grades">Gradebook</TabsTrigger>
        <TabsTrigger value="batches">Batches</TabsTrigger>
        <TabsTrigger value="import">CSV Import</TabsTrigger>
      </TabsList>
      <TabsContent value="grades" className="pt-3">
        Active gradebook matrix
      </TabsContent>
      <TabsContent value="batches" className="pt-3">
        Release batch management
      </TabsContent>
      <TabsContent value="import" className="pt-3">
        Dry-run &amp; apply CSV import
      </TabsContent>
    </Tabs>
  ),
};
