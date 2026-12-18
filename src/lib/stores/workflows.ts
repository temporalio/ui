import { derived, writable } from 'svelte/store';

import { page } from '$lib/stores/page';
import type { FilterParameters } from '$lib/types/workflows';
import { serverMeetsMinimumVersion } from '$lib/utilities/version-check';

import { temporalVersion } from './versions';

export const refresh = writable(0);
export const hideWorkflowQueryErrors = derived(
  [page],
  ([$page]) => $page.data?.settings?.hideWorkflowQueryErrors,
);

export const disableWorkflowCountsRefresh = derived(
  [page],
  ([$page]) => !!$page.data?.settings?.refreshWorkflowCountsDisabled,
);

export const canFetchChildWorkflows = derived(
  [temporalVersion],
  ([$temporalVersion]) => serverMeetsMinimumVersion('1.23.0', $temporalVersion),
);

export type ParsedParameters = FilterParameters & { timeRange?: string };
export const workflowsSearchParams = writable<string>('');

export const updating = writable(true);
export const loading = writable(true);
export const workflowCount = writable({
  count: 0,
  newCount: 0,
});
export const taskFailuresCount = writable(0);
export const workflowError = writable('');
export const workflowsQuery = writable<string>('');
