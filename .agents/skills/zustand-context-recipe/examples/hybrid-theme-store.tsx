'use client';

import { createStoreToolkit } from '@okyrychenko-dev/react-zustand-toolkit';

type ThemeStore = {
  mode: 'light' | 'dark';
  setMode: (mode: 'light' | 'dark') => void;
};

const themeToolkit = createStoreToolkit<ThemeStore>(
  (set) => ({
    mode: 'light',
    setMode: (mode) => set({ mode }),
  }),
  { name: 'Theme' },
);

export const {
  useStore: useGlobalThemeStore,
  useResolvedValue: useTheme,
  useResolvedStoreApi: useThemeStoreApi,
} = themeToolkit;

export const { Provider: ThemeProvider } = themeToolkit.provider;

export function ThemedCard() {
  const mode = useTheme((state) => state.mode);
  return <div data-theme={mode}>Card uses {mode} mode</div>;
}

export function Example() {
  return (
    <>
      <ThemedCard />
      <ThemeProvider onStoreInit={(store) => store.getState().setMode('dark')}>
        <ThemedCard />
      </ThemeProvider>
    </>
  );
}
