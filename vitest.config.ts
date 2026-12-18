import path from 'path';

import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';

import { catalogLocalPlugin } from './plugins/vite-plugin-catalog-local';

const COMPONENT_TESTS = ['**/*.svelte.test.ts'];
const CATALOG_SCRIPT_TESTS = ['scripts/catalog/**/*.test.ts'];

const EXCLUDE = [
  ...configDefaults.exclude,
  'package',
  'build',
  'e2e',
  'tests',
  '.svelte-kit',
  '.catalog-tmp/**',
];

export default defineConfig({
  plugins: [catalogLocalPlugin(), svelte({ compilerOptions: { hmr: false } })],
  resolve: {
    alias: [
      { find: '$lib', replacement: path.resolve(__dirname, './src/lib') },
      { find: '$types', replacement: path.resolve(__dirname, './src/types') },
      {
        find: '$components',
        replacement: path.resolve(__dirname, './src/lib/components/'),
      },
      {
        find: '$app',
        replacement: path.resolve(__dirname, './src/lib/svelte-mocks/app/'),
      },
      {
        find: '$fixtures',
        replacement: path.resolve(__dirname, './src/fixtures/'),
      },
    ],
  },
  test: {
    exclude: EXCLUDE,
    globals: true,
    coverage: {
      reporter: ['text', 'json', 'html'],
      exclude: [
        ...configDefaults.exclude,
        'src/lib/svelte-mocks/**/*',
        'src/lib/utilities/get-environment.ts',
        '**/*.test.ts',
      ],
    },
    globalSetup: ['./vitest-global-setup.ts'],
    environment: 'jsdom',
    setupFiles: ['./vitest-setup.ts', 'vitest-localstorage-mock'],
    server: {
      deps: {
        inline: ['date-fns'],
      },
    },
    projects: [
      {
        extends: true,
        resolve: {
          conditions: ['browser'],
        },
        test: {
          name: 'component',
          include: COMPONENT_TESTS,
          setupFiles: ['./src/lib/test-utilities/jsdom-browser-apis.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['**/*.test.ts', '**/*.spec.ts'],
          exclude: [...COMPONENT_TESTS, ...CATALOG_SCRIPT_TESTS],
        },
      },
      {
        extends: true,
        test: {
          name: 'catalog',
          include: CATALOG_SCRIPT_TESTS,
        },
      },
    ],
  },
});
