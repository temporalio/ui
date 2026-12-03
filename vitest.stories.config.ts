import path from 'node:path';

import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { sveltekit } from '@sveltejs/kit/vite';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    sveltekit(),
    storybookTest({
      configDir: path.join(import.meta.dirname, '.storybook/vitest'),
    }),
  ],
  // Without these, Vite discovers the dependencies mid-run on a cold cache and
  // reloads the browser, which fails the stories running at that moment.
  optimizeDeps: {
    include: [
      '@storybook/addon-themes',
      'class-variance-authority',
      'i18next',
      'storybook/actions',
      'storybook/internal/core-events',
      'storybook/theming',
      'sveltekit-superforms',
      'sveltekit-superforms/adapters',
      'tailwind-merge',
      'zod/v3',
    ],
  },
  test: {
    name: 'storybook',
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
