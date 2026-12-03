import type { StorybookConfig } from '@storybook/sveltekit';

import baseConfig from '../main.ts';

const config: StorybookConfig = {
  ...baseConfig,
  stories: ['../../src/lib/io/**/*.stories.@(ts|svelte)'],
};

export default config;
