import { derived } from 'svelte/store';

import { serverMeetsMinimumVersion } from '$lib/utilities/version-check';
import { workflowBulkActionsEnabled } from '$lib/utilities/workflow-bulk-actions-enabled';

import { supportsAdvancedVisibility } from './advanced-visibility';
import { settings } from './settings';
import { temporalVersion } from './versions';

export const supportsWorkflowBulkActions = derived(
  [temporalVersion, supportsAdvancedVisibility, settings],
  ([$temporalVersion, $supportsAdvancedVisibility, $settings]) =>
    serverMeetsMinimumVersion('1.18.1', $temporalVersion) &&
    $supportsAdvancedVisibility &&
    workflowBulkActionsEnabled($settings),
);
