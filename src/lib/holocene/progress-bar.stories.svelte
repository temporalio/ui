<script lang="ts" module>
  import { defineMeta } from '@storybook/sveltekit';

  import ProgressBar from '$lib/holocene/progress-bar.svelte';

  const { Story } = defineMeta({
    title: 'Holocene/Components/Progress Bar',
    component: ProgressBar,
  });
</script>

<Story name="Full" asChild>
  <div class="relative mx-auto p-8">
    <ProgressBar />
  </div>
</Story>

<Story name="Subtle, Comet" asChild>
  <div class="relative mx-auto p-8">
    <ProgressBar subtle />
  </div>
</Story>
