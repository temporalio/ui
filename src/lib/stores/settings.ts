import { derived } from 'svelte/store';

import { page } from '$lib/stores/page';

export const settings = derived([page], ([$page]) => $page.data.settings);
