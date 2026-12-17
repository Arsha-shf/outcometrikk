'use client';

import { useCallback, useRef, useState, type SetStateAction } from 'react';

export interface UseControllableStateParams<T> {
  prop?: T;
  defaultProp: T;
  onChange?: (value: T) => void;
}

/**
 * Manages state that can operate in either controlled (`prop !== undefined`)
 * or uncontrolled (`defaultProp`) mode, keeping functional updaters consistent.
 */
export function useControllableState<T>({
  prop,
  defaultProp,
  onChange,
}: UseControllableStateParams<T>): readonly [
  T,
  (nextValue: SetStateAction<T>) => void,
] {
  const [uncontrolledValue, setUncontrolledValue] = useState<T>(defaultProp);
  const isControlled = prop !== undefined;
  const value = isControlled ? prop : uncontrolledValue;

  const valueRef = useRef(value);
  valueRef.current = value;

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const setValue = useCallback(
    (nextValue: SetStateAction<T>) => {
      const resolved =
        typeof nextValue === 'function'
          ? (nextValue as (prevState: T) => T)(valueRef.current)
          : nextValue;

      if (!isControlled) {
        setUncontrolledValue(resolved);
      }

      if (!Object.is(resolved, valueRef.current)) {
        onChangeRef.current?.(resolved);
      }
    },
    [isControlled],
  );

  return [value, setValue] as const;
}
