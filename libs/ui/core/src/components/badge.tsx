import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from '../primitives/slot';
import { cn } from '../utils/cn';

const statusDotBase =
  'before:size-1.5 before:shrink-0 before:rounded-full before:bg-current has-[>svg]:before:hidden';

const badgeVariants = cva(
  'group/badge inline-flex w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border border-transparent px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow] duration-150 ease-snappy motion-reduce:transition-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground [a&]:hover:bg-primary/90',
        secondary:
          'bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/80',
        destructive: cn(
          'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)] focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40',
          statusDotBase,
        ),
        outline:
          'border-[var(--hairline-strong,var(--border))] bg-[var(--surface-panel,transparent)] text-foreground [a&]:hover:bg-muted',
        ghost: '[a&]:hover:bg-muted [a&]:hover:text-muted-foreground',
        link: 'text-primary underline-offset-4 [a&]:hover:underline',
        success: cn(
          'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-fg)]',
          statusDotBase,
        ),
        warning: cn(
          'border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)]',
          statusDotBase,
        ),
        info: cn(
          'border-[var(--status-info-border)] bg-[var(--status-info-bg)] text-[var(--status-info-fg)]',
          statusDotBase,
        ),
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

/** Compact pill/tag component with SevenUI-inspired status tone indicators and `asChild` composition. */
function Badge({
  className,
  variant = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'span';

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
