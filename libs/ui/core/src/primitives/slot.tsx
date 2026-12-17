import * as React from 'react';
import { Slot as RadixSlot } from 'radix-ui';

export interface AsChildProps {
  /**
   * When true, merges props and behavior onto the single immediate child element
   * instead of rendering the default host element.
   */
  asChild?: boolean;
}

export type PolymorphicComponentProps<
  TElement extends React.ElementType,
  TProps = object,
> = TProps &
  AsChildProps &
  Omit<React.ComponentPropsWithoutRef<TElement>, keyof TProps | 'asChild'>;

export const Slot = RadixSlot.Root;
export const Slottable = RadixSlot.Slottable;
