import type { ClusterInformation } from '$lib/types/global';

import { serverMeetsMinimumVersion } from './version-check';

export const advancedVisibilityEnabled = (
  cluster: ClusterInformation,
  version: string,
) => {
  return (
    cluster?.visibilityStore?.includes('elasticsearch') ||
    serverMeetsMinimumVersion('1.20', version)
  );
};
