import type { ClusterInformation } from '$lib/types/global';

import { meetsMinimumVersion } from './version-check';

export const advancedVisibilityEnabled = (
  cluster: ClusterInformation,
  version: string,
) => {
  return (
    cluster?.visibilityStore?.includes('elasticsearch') ||
    meetsMinimumVersion('1.20', version)
  );
};

export const advancedVisibilityEnabledWithOrderBy = (
  cluster: ClusterInformation,
) => {
  return cluster?.visibilityStore?.includes('elasticsearch');
};
