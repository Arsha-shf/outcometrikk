'use client';

import { createContext, useContext } from 'react';
import type { DialogContextValue } from './dialog.types';

export const DialogContext = createContext<DialogContextValue | null>(null);

/**
 * Reads the enclosing `Dialog` state and close callback.
 */
export function useDialogContext(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error(
      'Dialog compound components must be rendered inside <Dialog>.',
    );
  }
  return ctx;
}
