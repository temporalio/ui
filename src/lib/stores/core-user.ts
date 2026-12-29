import { readable, type Readable } from 'svelte/store';

import { getContext, hasContext } from 'svelte';

import { type CoreUser, CoreUserKey } from '$lib/models/core-user';

export const defaultCoreUserStore: Readable<CoreUser> = readable({
  namespaceWriteDisabled: () => false,
  isActivityCommandsDisabled: false,
  isExecutionChainPageEnabled:
    import.meta.env.VITE_EXECUTION_CHAIN_PAGE_ENABLED === 'true',
});

export const coreUserStore = (): Readable<CoreUser> => {
  if (!hasContext(CoreUserKey)) return defaultCoreUserStore;
  return getContext(CoreUserKey);
};
