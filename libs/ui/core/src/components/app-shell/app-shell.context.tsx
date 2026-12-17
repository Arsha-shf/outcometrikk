'use client';

import { createContext, useContext } from 'react';
import type { AppShellContextValue } from './app-shell.types';

export const AppShellContext = createContext<AppShellContextValue | null>(null);

/**
 * Reads the enclosing `AppShell` collapse and mobile-drawer state.
 */
export function useAppShell(): AppShellContextValue {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error(
      'AppShell compound components must be rendered inside <AppShell>.',
    );
  }
  return ctx;
}
