import { translate } from '$lib/i18n/translate';
import type { NamespaceHeaderLabel } from '$lib/stores/configurable-table-columns';
import type { DescribeNamespaceResponse } from '$lib/types';
import type { TableSortColumn } from '$lib/utilities/table-sort';

export const namespaceColumnLabel = (label: string): string => {
  switch (label as NamespaceHeaderLabel) {
    case 'Name':
      return translate('common.name');
    case 'Description':
      return translate('common.description');
    case 'Owner':
      return translate('namespaces.owner');
    case 'Retention Period':
      return translate('namespaces.retention-period');
    case 'Global':
      return translate('namespaces.global');
    case 'Clusters':
      return translate('namespaces.clusters');
    case 'Active Cluster':
      return translate('namespaces.active-cluster');
    case 'History Archival':
      return translate('namespaces.history-archival');
    case 'Visibility Archival':
      return translate('namespaces.visibility-archival');
    case 'Failover Version':
      return translate('namespaces.failover-version');
    case 'ID':
      return translate('common.id');
    default:
      return label;
  }
};

export const retentionInSeconds = (
  namespace: DescribeNamespaceResponse,
): number | undefined => {
  const ttl = namespace.config?.workflowExecutionRetentionTtl;
  if (ttl == null) return undefined;
  const seconds =
    typeof ttl === 'object' ? Number(ttl.seconds ?? 0) : parseInt(String(ttl));
  return Number.isFinite(seconds) ? seconds : undefined;
};

const namespaceSortColumns: Record<
  NamespaceHeaderLabel,
  TableSortColumn<DescribeNamespaceResponse>
> = {
  Name: {
    getValue: (namespace) => namespace.namespaceInfo?.name,
    type: 'string',
  },
  Description: {
    getValue: (namespace) => namespace.namespaceInfo?.description,
    type: 'string',
  },
  Owner: {
    getValue: (namespace) => namespace.namespaceInfo?.ownerEmail,
    type: 'string',
  },
  'Retention Period': { getValue: retentionInSeconds, type: 'number' },
  Global: {
    getValue: (namespace) => namespace.isGlobalNamespace,
    type: 'boolean',
  },
  Clusters: {
    getValue: (namespace) =>
      namespace.replicationConfig?.clusters
        ?.map(({ clusterName }) => clusterName)
        .join(', '),
    type: 'string',
  },
  'Active Cluster': {
    getValue: (namespace) => namespace.replicationConfig?.activeClusterName,
    type: 'string',
  },
  'History Archival': {
    getValue: (namespace) => namespace.config?.historyArchivalState?.toString(),
    type: 'string',
  },
  'Visibility Archival': {
    getValue: (namespace) =>
      namespace.config?.visibilityArchivalState?.toString(),
    type: 'string',
  },
  'Failover Version': {
    getValue: (namespace) => namespace.failoverVersion?.toString(),
    type: 'integer',
  },
  ID: { getValue: (namespace) => namespace.namespaceInfo?.id, type: 'string' },
};

export const getNamespaceSortColumn = (
  label: string,
): TableSortColumn<DescribeNamespaceResponse> | undefined =>
  Object.prototype.hasOwnProperty.call(namespaceSortColumns, label)
    ? namespaceSortColumns[label as NamespaceHeaderLabel]
    : undefined;
