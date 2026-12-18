import path from 'path';

import adapter from '@sveltejs/adapter-static';
import vercel from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { sveltePreprocess } from 'svelte-preprocess';
import { defineConfig } from 'vite';

import { catalogLocalPlugin } from './plugins/vite-plugin-catalog-local';
import { oidcServerPlugin } from './plugins/vite-plugin-oidc-server';
import { temporalServer } from './plugins/vite-plugin-temporal-server';
import { uiServerPlugin } from './plugins/vite-plugin-ui-server';

const ci = !!process.env.VERCEL;

const buildPath = process.env.BUILD_PATH || 'build';

export default defineConfig({
  plugins: [
    catalogLocalPlugin(),
    sveltekit({
      // Consult https://github.com/sveltejs/svelte-preprocess
      // for more information about preprocessors
      preprocess: [
        sveltePreprocess({
          postcss: true,
        }),
      ],
      compilerOptions: {
        runes: ({ filename }) =>
          filename.includes('node_modules') ? undefined : true,
      },
      alias: {
        $lib: 'src/lib',
        '$lib/*': 'src/lib/*',
        $types: 'src/lib/types',
        '$types/*': 'src/lib/types/*',
        '$components/*': 'src/components/*',
        '$fixtures/*': 'src/fixtures/*',
      },
      adapter: ci
        ? vercel()
        : adapter({
            fallback: 'index.html',
            pages: buildPath,
            assets: buildPath,
          }),
      prerender: {
        entries: [],
      },
      csp: {
        mode: 'auto',
        // 'self' rather than 'strict-dynamic': the static build gets a hash, not
        // a nonce, and hashes don't propagate to the bootstrap's import() of the
        // entry chunks. Chrome 158+ blocks those imports under 'strict-dynamic'
        // (crbug.com/515948871). See temporalio/ui#4125.
        directives: { 'script-src': ['self'] },
      },
    }),
    oidcServerPlugin(),
    temporalServer(),
    uiServerPlugin(),
  ],
  optimizeDeps: {
    include: ['date-fns', 'date-fns-tz'],
  },
  build: {
    // Keep JS transforms aligned with package.json browserslist; Vite 8 defaults to newer browsers.
    target: ['chrome87', 'edge88', 'firefox78', 'safari14'],
  },
  resolve: {
    alias: {
      $types: path.resolve('./src/types'),
      $fixtures: path.resolve('./src/fixtures'),
      $components: path.resolve('./src/lib/components/'),
      $holocene: path.resolve('./src/lib/holocene'),
    },
  },
  server: {
    port: 3000,
  },
  preview: {
    port: 3000,
  },
});
