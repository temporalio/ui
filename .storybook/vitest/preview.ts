import type { Preview } from '@storybook/sveltekit';

import basePreview from '../preview';

// Storybook's own UI sets globalThis.STORIES, which makes sveltekit-superforms
// fall back to an empty page. Vitest doesn't, so superForm() throws on the
// mocked page store's undefined value unless a page is provided.
const preview: Preview = {
  ...basePreview,
  parameters: {
    ...basePreview.parameters,
    sveltekit_experimental: { stores: { page: {} } },
  },
};

export default preview;
