import type * as React from 'react';
import type { VariantProps } from 'class-variance-authority';
import type { AsChildProps } from '../../primitives/slot';
import type { buttonGroupVariants, buttonVariants } from './button.variants';

export interface ButtonProps
  extends
    React.ComponentProps<'button'>,
    VariantProps<typeof buttonVariants>,
    AsChildProps {}

export interface ButtonGroupProps
  extends
    React.ComponentProps<'div'>,
    VariantProps<typeof buttonGroupVariants> {}
