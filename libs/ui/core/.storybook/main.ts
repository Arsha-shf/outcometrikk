import type { StorybookConfig } from '@storybook/react-vite';
import tailwindcss from '@tailwindcss/vite';

const config: StorybookConfig = {
  stories: [
    '../src/**/*.stories.@(ts|tsx)',
    '../../modules/*/src/**/*.stories.tsx',
  ],
  addons: ['@storybook/addon-a11y'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  viteFinal: async (viteConfig) => {
    viteConfig.plugins = viteConfig.plugins ?? [];
    viteConfig.plugins.push(tailwindcss());
    viteConfig.define = { ...viteConfig.define, 'process.env': '{}' };
    viteConfig.esbuild = { ...viteConfig.esbuild, jsx: 'automatic' };
    viteConfig.resolve = {
      ...viteConfig.resolve,
      alias: {
        ...viteConfig.resolve?.alias,
        'next/link': new URL('./next-link.tsx', import.meta.url).pathname,
      },
    };
    return viteConfig;
  },
};

export default config;
