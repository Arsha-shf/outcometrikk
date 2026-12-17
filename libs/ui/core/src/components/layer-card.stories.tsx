import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from './badge';
import {
  LayerCard,
  LayerCardAction,
  LayerCardDescription,
  LayerCardFooter,
  LayerCardHeader,
  LayerCardPanel,
  LayerCardTitle,
} from './layer-card';

const meta: Meta<typeof LayerCard> = {
  title: 'Core/LayerCard',
  component: LayerCard,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof LayerCard>;

export const TrayWithPanels: Story = {
  render: () => (
    <LayerCard className="max-w-lg">
      <LayerCardHeader>
        <LayerCardTitle>Publication ledger</LayerCardTitle>
        <LayerCardDescription>
          Concentric tray wrapping elevated metric panels
        </LayerCardDescription>
        <LayerCardAction>
          <Badge variant="success">Published</Badge>
        </LayerCardAction>
      </LayerCardHeader>
      <LayerCardPanel>
        <p className="text-xs font-medium text-muted-foreground">Cohort mean</p>
        <p className="tabular-mono mt-1 text-2xl font-semibold">81.2 / 100</p>
      </LayerCardPanel>
      <LayerCardFooter>Immutable decimal snapshot · Series v3</LayerCardFooter>
    </LayerCard>
  ),
};

export const StandalonePanel: Story = {
  render: () => (
    <LayerCard className="max-w-sm">
      <p className="text-sm font-medium">Standalone fallback panel</p>
      <p className="text-xs text-muted-foreground">
        Without a nested LayerCardPanel, the root promotes itself cleanly to an
        elevated surface.
      </p>
    </LayerCard>
  ),
};
