import type { StorybookConfig } from '@storybook/html-vite';

const config: StorybookConfig = {
  stories: ['../client/**/*.stories.@(ts|js)'],
  addons: [],
  framework: {
    name: '@storybook/html-vite',
    options: {},
  },
  core: {
    allowedHosts: ['.localhost', '.try.routeup.dev'],
  },
};

export default config;