import * as React from 'react';
import { cn } from '../utils/cn';

/**
 * Accessible screen-reader-only wrapper primitive.
 */
export function VisuallyHidden({
  className,
  ...props
}: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="visually-hidden"
      className={cn('sr-only', className)}
      {...props}
    />
  );
}
