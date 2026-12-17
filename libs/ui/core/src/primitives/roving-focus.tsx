'use client';

import * as React from 'react';
import { composeEventHandlers } from '../utils/merge-props';
import { Slot } from './slot';

export interface RovingFocusGroupProps extends React.ComponentProps<'div'> {
  orientation?: 'vertical' | 'horizontal' | 'both';
  loop?: boolean;
  asChild?: boolean;
}

function getFocusableItems(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      '[data-roving-focus-item]:not([disabled]):not([aria-disabled="true"])',
    ),
  );
}

/**
 * Headless keyboard arrow-key navigation container (`ArrowUp`/`ArrowDown`/`Home`/`End`).
 */
export function RovingFocusGroup({
  orientation = 'vertical',
  loop = true,
  asChild = false,
  onKeyDown,
  children,
  ...props
}: RovingFocusGroupProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);

  const handleKeyDown = composeEventHandlers(
    onKeyDown,
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const container = containerRef.current;
      if (!container) return;

      const items = getFocusableItems(container);
      if (items.length === 0) return;

      const prevKeys =
        orientation === 'vertical'
          ? ['ArrowUp']
          : orientation === 'horizontal'
            ? ['ArrowLeft']
            : ['ArrowUp', 'ArrowLeft'];
      const nextKeys =
        orientation === 'vertical'
          ? ['ArrowDown']
          : orientation === 'horizontal'
            ? ['ArrowRight']
            : ['ArrowDown', 'ArrowRight'];

      const activeElement = document.activeElement as HTMLElement | null;
      const currentIndex = activeElement ? items.indexOf(activeElement) : -1;

      let targetIndex: number | null = null;
      if (event.key === 'Home') {
        targetIndex = 0;
      } else if (event.key === 'End') {
        targetIndex = items.length - 1;
      } else if (nextKeys.includes(event.key)) {
        if (currentIndex === -1) targetIndex = 0;
        else if (currentIndex + 1 < items.length)
          targetIndex = currentIndex + 1;
        else if (loop) targetIndex = 0;
      } else if (prevKeys.includes(event.key)) {
        if (currentIndex === -1) targetIndex = items.length - 1;
        else if (currentIndex - 1 >= 0) targetIndex = currentIndex - 1;
        else if (loop) targetIndex = items.length - 1;
      }

      if (targetIndex !== null && items[targetIndex]) {
        event.preventDefault();
        items[targetIndex].focus();
      }
    },
  );

  const Comp = asChild ? Slot : 'div';
  return (
    <Comp ref={containerRef} onKeyDown={handleKeyDown} {...props}>
      {children}
    </Comp>
  );
}

export interface RovingFocusItemProps extends React.ComponentProps<'button'> {
  asChild?: boolean;
}

/**
 * Marks a focusable child inside a `RovingFocusGroup`.
 */
export function RovingFocusItem({
  asChild = false,
  ...props
}: RovingFocusItemProps) {
  const Comp = asChild ? Slot : 'button';
  return <Comp data-roving-focus-item="" {...props} />;
}
