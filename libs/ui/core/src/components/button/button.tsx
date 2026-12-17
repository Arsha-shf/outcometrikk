import * as React from 'react';
import { Slot } from '../../primitives/slot';
import { cn } from '../../utils/cn';
import type { ButtonGroupProps, ButtonProps } from './button.types';
import { buttonGroupVariants, buttonVariants } from './button.variants';

/**
 * Tactile, accessible button supporting CVA variants and `asChild` polymorphism.
 */
export function Button({
  className,
  variant = 'default',
  size = 'default',
  effect = 'none',
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, effect, className }))}
      {...props}
    />
  );
}

/**
 * Compound group container that joins adjacent `Button` controls with shared borders.
 */
export function ButtonGroup({
  className,
  orientation = 'horizontal',
  ...props
}: ButtonGroupProps) {
  return (
    <div
      role="group"
      data-slot="button-group"
      data-orientation={orientation}
      className={cn(buttonGroupVariants({ orientation }), className)}
      {...props}
    />
  );
}
