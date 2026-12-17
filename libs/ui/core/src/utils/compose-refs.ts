import type { Ref, RefCallback } from 'react';

function assignRef<T>(
  ref: Ref<T> | undefined,
  value: T | null,
): (() => void) | void {
  if (typeof ref === 'function') {
    return ref(value) ?? undefined;
  }
  if (ref && typeof ref === 'object') {
    (ref as { current: T | null }).current = value;
  }
  return undefined;
}

/**
 * Merges multiple React refs (callback refs and RefObjects) into one stable callback ref.
 * Supports React 19 ref cleanup functions.
 */
export function composeRefs<T>(
  ...refs: Array<Ref<T> | undefined>
): RefCallback<T> {
  return (node: T | null) => {
    const cleanups: Array<() => void> = [];
    for (const ref of refs) {
      const cleanup = assignRef(ref, node);
      if (typeof cleanup === 'function') {
        cleanups.push(cleanup);
      }
    }
    if (cleanups.length > 0) {
      return () => {
        for (const cleanup of cleanups) cleanup();
      };
    }
    return undefined;
  };
}
