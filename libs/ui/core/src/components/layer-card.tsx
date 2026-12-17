'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from '../primitives/slot';
import { cn } from '../utils/cn';

/**
 * SevenUI LayerCard: a recessed outer tray housing concentric elevated inner panels,
 * chrome headers/footers aligned with inner panel content, and automatic standalone
 * surface fallback when rendered without nested `LayerCardPanel` elements.
 */
export const layerCardVariants = cva(
  [
    'group/layer-card relative flex min-w-0 rounded-(--layer-card-radius) bg-clip-padding px-(--layer-card-pad-x) py-(--layer-card-pad-y) text-sm text-card-foreground shadow-(--layer-card-shadow)',
    'bg-[color:color-mix(in_oklch,var(--layer-card-fill),var(--destructive)_var(--layer-card-tone-mix))] border-[color:var(--layer-card-tone-border,var(--layer-card-border-color))]',
    '[:where(&)]:[--layer-card-radius:var(--radius-xl,14px)]',
    '[:where(&)]:[--layer-card-pad-x:var(--layer-card-inset)] [:where(&)]:[--layer-card-pad-y:var(--layer-card-inset)] [:where(&)]:[--layer-card-fill:var(--layer-card-bg)] [:where(&)]:[--layer-card-shadow:0_0_#0000]',
    '[:where(&)]:[--layer-card-border-color:var(--hairline,var(--border))]',
    '[:where(&)]:[--layer-card-panel-radius:max(0px,calc(var(--layer-card-radius)-var(--layer-card-inset)-var(--layer-card-border-width)))]',
    '[:where(&)]:[--layer-card-bar-px:calc(var(--layer-card-panel-px)+1px)]',
    '[&:not(:has([data-slot=layer-card-panel]))]:[--layer-card-fill:var(--layer-card-panel-bg)] [&:not(:has([data-slot=layer-card-panel]))]:[--layer-card-pad-x:var(--layer-card-panel-px)] [&:not(:has([data-slot=layer-card-panel]))]:[--layer-card-pad-y:var(--layer-card-panel-py)] [&:not(:has([data-slot=layer-card-panel]))]:[--layer-card-shadow:var(--elevation-raised)]',
    '[&:not(:has([data-slot=layer-card-panel]))]:[--layer-card-bar-px:0px] [&:not(:has([data-slot=layer-card-panel]))]:[--layer-card-bar-py:0px]',
  ],
  {
    variants: {
      variant: {
        default:
          'border [--layer-card-border-width:1px] [--layer-card-bg:var(--surface-tray,color-mix(in_oklch,var(--muted)_55%,transparent))] [--layer-card-panel-bg:var(--surface-panel,var(--card))]',
        inverse:
          'border [--layer-card-border-width:1px] [--layer-card-bg:var(--surface-panel,var(--card))] [--layer-card-panel-bg:var(--surface-tray,color-mix(in_oklch,var(--muted)_50%,var(--card)))]',
        ghost:
          'border-0 [--layer-card-border-width:0px] [--layer-card-bg:var(--surface-tray,color-mix(in_oklch,var(--muted)_55%,transparent))] [--layer-card-panel-bg:var(--surface-panel,var(--card))]',
      },
      size: {
        xs: '[--layer-card-panel-px:calc(var(--panel-pad,1.125rem)*0.5)] [--layer-card-panel-py:calc(var(--panel-pad,1.125rem)*0.5)] [--layer-card-bar-py:calc(var(--panel-pad,1.125rem)*0.125)]',
        sm: '[--layer-card-panel-px:calc(var(--panel-pad,1.125rem)*0.75)] [--layer-card-panel-py:calc(var(--panel-pad,1.125rem)*0.75)] [--layer-card-bar-py:calc(var(--panel-pad,1.125rem)*0.375)]',
        default:
          '[--layer-card-panel-px:var(--panel-pad,1.125rem)] [--layer-card-panel-py:var(--panel-pad,1.125rem)] [--layer-card-bar-py:calc(var(--panel-pad,1.125rem)*0.5)]',
        lg: '[--layer-card-panel-px:calc(var(--panel-pad,1.125rem)*1.25)] [--layer-card-panel-py:calc(var(--panel-pad,1.125rem)*1.25)] [--layer-card-bar-py:calc(var(--panel-pad,1.125rem)*0.625)]',
      },
      orientation: {
        vertical: 'flex-col',
        horizontal: 'flex-row items-stretch',
      },
      stacked: {
        true: 'gap-0',
        false: 'gap-(--layer-card-gap)',
      },
      dense: {
        true: '[--layer-card-inset:0px] [--layer-card-gap:0px]',
        false: '',
      },
      tone: {
        default:
          '[--layer-card-tone-mix:0%] [--layer-card-tone-border:var(--layer-card-border-color)]',
        destructive:
          '[--layer-card-tone-mix:7%] [--layer-card-tone-border:color-mix(in_oklch,var(--destructive)_35%,transparent)]',
      },
    },
    compoundVariants: [
      {
        size: ['xs', 'sm'],
        dense: false,
        className: '[--layer-card-inset:0.25rem] [--layer-card-gap:0.25rem]',
      },
      {
        size: ['default', 'lg'],
        dense: false,
        className: '[--layer-card-inset:0.375rem] [--layer-card-gap:0.375rem]',
      },
      {
        orientation: 'vertical',
        dense: true,
        className:
          '[--layer-card-bar-px:var(--layer-card-panel-px)] [&>[data-slot=layer-card-panel]]:[--layer-card-panel-radius:0px] [&>[data-slot=layer-card-panel]]:border-x-0 [&>[data-slot=layer-card-panel]]:shadow-none [&>[data-slot=layer-card-panel]:first-child]:border-t-0 [&>[data-slot=layer-card-panel]:last-child]:border-b-0 [&>[data-slot=layer-card-panel]:first-child]:rounded-t-[max(0px,calc(var(--layer-card-radius)-var(--layer-card-border-width)))] [&>[data-slot=layer-card-panel]:last-child]:rounded-b-[max(0px,calc(var(--layer-card-radius)-var(--layer-card-border-width)))]',
      },
    ],
    defaultVariants: {
      variant: 'default',
      size: 'default',
      orientation: 'vertical',
      stacked: false,
      dense: false,
      tone: 'default',
    },
  },
);

export type LayerCardProps = React.ComponentProps<'div'> &
  VariantProps<typeof layerCardVariants> & { asChild?: boolean };

/** Concentric tray root component (`LayerCard`). */
export function LayerCard({
  className,
  variant = 'default',
  size = 'default',
  orientation = 'vertical',
  stacked = false,
  dense = false,
  tone = 'default',
  asChild = false,
  ...props
}: LayerCardProps) {
  const Comp = asChild ? Slot : 'div';
  return (
    <Comp
      data-slot="layer-card"
      data-variant={variant}
      data-size={size}
      data-orientation={orientation}
      data-tone={tone}
      className={cn(
        layerCardVariants({
          variant,
          size,
          orientation,
          stacked,
          dense,
          tone,
        }),
        className,
      )}
      {...props}
    />
  );
}

/** Chrome header row inside a `LayerCard` aligned to inner panel padding. */
export function LayerCardHeader({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="layer-card-header"
      className={cn(
        'group/layer-card-header grid auto-rows-min items-start gap-0.5 px-(--layer-card-bar-px) py-(--layer-card-bar-py) has-data-[slot=layer-card-action]:grid-cols-[1fr_auto]',
        className,
      )}
      {...props}
    />
  );
}

/** Heading element inside `LayerCardHeader`. */
export function LayerCardTitle({
  className,
  asChild = false,
  ...props
}: React.ComponentProps<'div'> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'div';
  return (
    <Comp
      data-slot="layer-card-title"
      className={cn('text-sm leading-snug font-medium', className)}
      {...props}
    />
  );
}

/** Secondary description inside `LayerCardHeader`. */
export function LayerCardDescription({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="layer-card-description"
      className={cn('text-xs text-muted-foreground', className)}
      {...props}
    />
  );
}

/** Trailing action slot inside `LayerCardHeader`. */
export function LayerCardAction({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="layer-card-action"
      className={cn(
        'col-start-2 row-span-2 row-start-1 self-center justify-self-end group-has-data-[slot=layer-card-description]/layer-card-header:self-start',
        className,
      )}
      {...props}
    />
  );
}

/** Elevated inner surface nested inside `LayerCard` with concentric corner radius. */
export function LayerCardPanel({
  className,
  fit = false,
  asChild = false,
  ...props
}: React.ComponentProps<'div'> & { fit?: boolean; asChild?: boolean }) {
  const Comp = asChild ? Slot : 'div';
  return (
    <Comp
      data-slot="layer-card-panel"
      data-fit={fit ? 'true' : undefined}
      className={cn(
        'relative min-w-0 rounded-(--layer-card-panel-radius) border border-[color:var(--layer-card-border-color)] bg-(--layer-card-panel-bg) bg-clip-padding px-(--layer-card-panel-px) py-(--layer-card-panel-py) text-card-foreground shadow-[var(--elevation-raised)]',
        !fit && 'grow',
        className,
      )}
      {...props}
    />
  );
}

/** Chrome footer bar inside `LayerCard`. */
export function LayerCardFooter({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="layer-card-footer"
      className={cn(
        'flex items-center gap-2 px-(--layer-card-bar-px) py-(--layer-card-bar-py) text-xs text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}
