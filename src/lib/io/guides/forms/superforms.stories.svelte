<script lang="ts" module>
  import { defineMeta } from '@storybook/sveltekit';

  import SuperFormsExample from './superforms-example.svelte';

  const { Story } = defineMeta({
    title: 'Guides/Forms',
    component: SuperFormsExample,
  });
</script>

<Story name="SuperForms Examples" asChild>
  <SuperFormsExample />
</Story>
