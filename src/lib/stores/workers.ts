import { derived, writable } from 'svelte/store';

import { serverMeetsMinimumVersion } from '$lib/utilities/version-check';

import { temporalVersion } from './versions';

export const refresh = writable(0);

export const workerCount = writable({
  count: 0,
  newCount: 0,
});

export const workerCountEnabled = derived(
  [temporalVersion],
  ([$temporalVersion]) => serverMeetsMinimumVersion('1.32.0', $temporalVersion),
);
