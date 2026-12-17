import type * as React from 'react';
import { cn } from './cn';

type AnyProps = Record<string, unknown>;

/**
 * Composes two event handlers so the child handler runs before the parent handler
 * unless `defaultPrevented` is checked by callers.
 */
export function composeEventHandlers<E extends { defaultPrevented?: boolean }>(
  originalHandler?: (event: E) => void,
  ourHandler?: (event: E) => void,
  {
    checkForDefaultPrevented = true,
  }: { checkForDefaultPrevented?: boolean } = {},
): (event: E) => void {
  return (event: E) => {
    originalHandler?.(event);
    if (!checkForDefaultPrevented || !event?.defaultPrevented) {
      ourHandler?.(event);
    }
  };
}

/**
 * Deterministically merges slot/host props with child props:
 * - Event handlers (`on[A-Z]*`) are chained in child-then-slot order
 * - `style` objects are shallow-merged
 * - `className` strings are merged via `cn`
 */
export function mergeProps(
  slotProps: AnyProps,
  childProps: AnyProps,
): AnyProps {
  const overrideProps: AnyProps = { ...childProps };

  for (const propName of Object.keys(childProps)) {
    const slotValue = slotProps[propName];
    const childValue = childProps[propName];

    const isHandler = /^on[A-Z]/.test(propName);
    if (isHandler) {
      if (typeof slotValue === 'function' && typeof childValue === 'function') {
        overrideProps[propName] = (...args: unknown[]) => {
          (childValue as (...a: unknown[]) => unknown)(...args);
          (slotValue as (...a: unknown[]) => unknown)(...args);
        };
      } else if (typeof slotValue === 'function') {
        overrideProps[propName] = slotValue;
      }
    } else if (propName === 'style') {
      overrideProps[propName] = {
        ...(slotValue as React.CSSProperties | undefined),
        ...(childValue as React.CSSProperties | undefined),
      };
    } else if (propName === 'className') {
      overrideProps[propName] = cn(
        slotValue as string | undefined,
        childValue as string | undefined,
      );
    }
  }

  return { ...slotProps, ...overrideProps };
}
