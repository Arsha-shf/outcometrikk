import * as React from 'react';
import type { Preview } from '@storybook/react-vite';
import {
  ThemeProvider,
  applyThemeToDocument,
  type ThemePreference,
} from '../src/components/theme-provider';
import './storybook.css';

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Color theme',
      toolbar: {
        title: 'Theme',
        icon: 'circlehollow',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: 'light',
  },
  decorators: [
    (Story, context) => {
      const theme = (context.globals.theme ?? 'light') as ThemePreference;
      React.useEffect(() => {
        applyThemeToDocument(theme === 'dark' ? 'dark' : 'light');
      }, [theme]);

      return (
        <ThemeProvider defaultTheme={theme}>
          <div className="bg-background p-4 text-foreground">
            <Story />
          </div>
        </ThemeProvider>
      );
    },
  ],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
};

export default preview;
