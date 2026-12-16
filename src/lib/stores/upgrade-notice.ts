import { writable } from 'svelte/store';

import { persistStore } from './persist-store';

export const dismissedUpgradeNotices = persistStore<string[]>(
  'dismissedUpgradeNotices',
  [],
);

export const sessionDismissedNotices = writable<string[]>([]);
