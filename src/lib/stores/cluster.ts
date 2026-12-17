import { derived } from 'svelte/store';

import { page } from '$lib/stores/page';

export const cluster = derived([page], ([$page]) => {
  return $page.data?.cluster;
});
