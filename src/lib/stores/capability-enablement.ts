import { derived } from 'svelte/store';

import { page } from '$lib/stores/page';
import { serverMeetsMinimumVersion } from '$lib/utilities/version-check';

import { temporalVersion } from './versions';

export const prefixSearchEnabled = derived(
  [page, temporalVersion],
  ([$page, $temporalVersion]) => {
    const serverVersionEnabled = serverMeetsMinimumVersion(
      '1.23.0',
      $temporalVersion,
    );
    const capabilitiesEnabled = Boolean(
      $page.data?.systemInfo?.capabilities?.prefixSearch,
    );
    return serverVersionEnabled || capabilitiesEnabled;
  },
);
