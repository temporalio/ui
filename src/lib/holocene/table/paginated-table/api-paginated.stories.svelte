<script lang="ts" module>
  import { defineMeta } from '@storybook/sveltekit';

  import { page } from '$app/state';

  import Example from './api-paginated-sort-harness.svelte';

  type MutablePage = {
    url: URL;
    params: Record<string, string>;
    data: Record<string, unknown>;
  };

  const { Story } = defineMeta({
    title: 'Holocene/Components/Table/API Paginated',
    component: Example,
    beforeEach: () => {
      const mockPage = page as unknown as MutablePage;
      mockPage.url = new URL('http://localhost/table');
      mockPage.params = {};
      mockPage.data = {};
    },
  });
</script>

<Story name="Sortable" args={{ total: 5 }} />
<Story name="Unknown total" />
<Story
  name="Empty"
  args={{ onFetch: async () => async () => ({ items: [], nextPageToken: '' }) }}
/>
<Story
  name="Loading"
  args={{ onFetch: async () => async () => new Promise(() => {}) }}
/>
<Story
  name="Error"
  args={{
    onFetch: async () => async () => {
      throw new Error('Unable to load results');
    },
  }}
/>
