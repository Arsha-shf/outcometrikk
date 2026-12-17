'use client';

import { useEffect, useRef } from 'react';

/**
 * Invokes `onEscape` when the Escape key is pressed while `active` is true.
 */
export function useEscapeKey(active: boolean, onEscape: () => void): void {
  const callbackRef = useRef(onEscape);
  callbackRef.current = onEscape;

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        callbackRef.current();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active]);
}
