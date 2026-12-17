import { derived } from 'svelte/store';

import { page } from '$lib/stores/page';
import { advancedVisibilityEnabled } from '$lib/utilities/advanced-visibility-enabled';

import { cluster } from './cluster';
import { temporalVersion } from './versions';

export const isCloud = derived(
  [page],
  ([$page]) => $page.data?.settings?.runtimeEnvironment?.isCloud,
);

export const supportsAdvancedVisibility = derived(
  [cluster, temporalVersion],
  ([$cluster, $temporalVersion]) =>
    advancedVisibilityEnabled($cluster, $temporalVersion),
);
