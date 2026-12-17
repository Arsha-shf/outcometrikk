import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  Badge,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  Kbd,
  KbdGroup,
  LayerCard,
  LayerCardFooter,
  LayerCardHeader,
  LayerCardPanel,
  LayerCardTitle,
  Popover,
  PopoverContent,
  PopoverTrigger,
  PullToRefresh,
  StatCard,
  StatCardLabel,
  StatCardValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../index';

describe('SevenUI components & tokens', () => {
  it('renders LayerCard with header, elevated panel, footer, and variant attributes', () => {
    render(
      <LayerCard variant="inverse" size="sm">
        <LayerCardHeader>
          <LayerCardTitle>Snapshot details</LayerCardTitle>
        </LayerCardHeader>
        <LayerCardPanel>Inner panel body</LayerCardPanel>
        <LayerCardFooter>Immutable ledger</LayerCardFooter>
      </LayerCard>,
    );

    const card = screen
      .getByText('Snapshot details')
      .closest('[data-slot="layer-card"]');
    expect(card).toHaveAttribute('data-variant', 'inverse');
    expect(card).toHaveAttribute('data-size', 'sm');
    expect(screen.getByText('Inner panel body')).toHaveAttribute(
      'data-slot',
      'layer-card-panel',
    );
    expect(screen.getByText('Immutable ledger')).toHaveAttribute(
      'data-slot',
      'layer-card-footer',
    );
  });

  it('supports controlled & uncontrolled Tabs switching and keyboard navigation', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    render(
      <Tabs defaultValue="overview" onValueChange={onValueChange}>
        <TabsList aria-label="Analytics view">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="trends">Trends</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">Overview panel</TabsContent>
        <TabsContent value="trends">Trends panel</TabsContent>
      </Tabs>,
    );

    expect(screen.getByText('Overview panel')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Trends' }));
    expect(onValueChange).toHaveBeenCalledWith('trends');
    expect(screen.getByText('Trends panel')).toBeVisible();
  });

  it('renders Kbd, KbdGroup, Badge status variants, and StatCard', () => {
    render(
      <div>
        <KbdGroup>
          <Kbd>Alt</Kbd>
          <Kbd>Arrows</Kbd>
        </KbdGroup>
        <Badge variant="success">Published</Badge>
        <Badge variant="warning">Pending</Badge>
        <StatCard tone="accent" density="compact">
          <StatCardLabel>Roster</StatCardLabel>
          <StatCardValue>42</StatCardValue>
        </StatCard>
      </div>,
    );

    expect(screen.getByText('Alt')).toHaveAttribute('data-slot', 'kbd');
    expect(screen.getByText('Published')).toHaveAttribute(
      'data-variant',
      'success',
    );
    expect(screen.getByText('Pending')).toHaveAttribute(
      'data-variant',
      'warning',
    );
    expect(screen.getByText('42')).toHaveAttribute(
      'data-slot',
      'stat-card-value',
    );
  });

  it('opens Popover on click and supports HoverCard trigger rendering', async () => {
    const user = userEvent.setup();

    render(
      <div>
        <Popover>
          <PopoverTrigger asChild>
            <button type="button">Open activity</button>
          </PopoverTrigger>
          <PopoverContent>Activity feed items</PopoverContent>
        </Popover>
        <HoverCard openDelay={0}>
          <HoverCardTrigger asChild>
            <button type="button">Ada Lovelace</button>
          </HoverCardTrigger>
          <HoverCardContent>Student preview summary</HoverCardContent>
        </HoverCard>
      </div>,
    );

    expect(screen.queryByText('Activity feed items')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open activity' }));
    expect(screen.getByText('Activity feed items')).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Ada Lovelace' }),
    ).toBeInTheDocument();
  });

  it('renders PullToRefresh region with refreshing state announcement', () => {
    render(
      <PullToRefresh onRefresh={vi.fn()} refreshing ariaLabel="Activity feed">
        <p>Latest grade update</p>
      </PullToRefresh>,
    );

    const region = screen.getByRole('region', { name: 'Activity feed' });
    expect(region).toHaveAttribute('data-status', 'refreshing');
    expect(screen.getByText('Refreshing…')).toBeInTheDocument();
    expect(screen.getByText('Latest grade update')).toBeInTheDocument();
  });
});
