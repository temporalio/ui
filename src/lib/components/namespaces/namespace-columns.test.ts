import { describe, expect, it } from 'vitest';

import type { DescribeNamespaceResponse } from '$lib/types';

import {
  getNamespaceSortColumn,
  namespaceColumnLabel,
  retentionInSeconds,
} from './namespace-columns';

const namespace = (
  overrides: Partial<DescribeNamespaceResponse> = {},
): DescribeNamespaceResponse =>
  ({
    namespaceInfo: { name: 'default', id: 'abc' },
    config: { workflowExecutionRetentionTtl: '259200s' },
    replicationConfig: {
      activeClusterName: 'active',
      clusters: [{ clusterName: 'active' }, { clusterName: 'standby' }],
    },
    isGlobalNamespace: true,
    ...overrides,
  }) as unknown as DescribeNamespaceResponse;

describe('retentionInSeconds', () => {
  it('parses a duration string', () => {
    expect(retentionInSeconds(namespace())).toBe(259200);
  });

  it('reads a duration object', () => {
    expect(
      retentionInSeconds(
        namespace({
          config: { workflowExecutionRetentionTtl: { seconds: 3600 } },
        } as unknown as Partial<DescribeNamespaceResponse>),
      ),
    ).toBe(3600);
  });

  it('returns undefined without a retention', () => {
    expect(
      retentionInSeconds(
        namespace({ config: {} } as Partial<DescribeNamespaceResponse>),
      ),
    ).toBeUndefined();
  });
});

describe('getNamespaceSortColumn', () => {
  it('returns sortable values for known columns', () => {
    expect(getNamespaceSortColumn('Name')?.getValue(namespace())).toBe(
      'default',
    );
    expect(getNamespaceSortColumn('Clusters')?.getValue(namespace())).toBe(
      'active, standby',
    );
    expect(
      getNamespaceSortColumn('Retention Period')?.getValue(namespace()),
    ).toBe(259200);
  });

  it('returns undefined for unknown columns', () => {
    expect(getNamespaceSortColumn('toString')).toBeUndefined();
  });
});

describe('namespaceColumnLabel', () => {
  it('translates known labels and passes through unknown ones', () => {
    expect(namespaceColumnLabel('Retention Period')).toBe('Retention Period');
    expect(namespaceColumnLabel('ID')).toBe('ID');
    expect(namespaceColumnLabel('Custom')).toBe('Custom');
  });
});
