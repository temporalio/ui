import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';

import '$lib/test-utilities/jsdom-browser-apis';

import type { ComputeRegion } from './multi-region';
import type { ComputeInitialValues, RegionComputeValues } from './shared';

import PerRegion from './compute-provider-per-region-test-double.svelte';

const regions: ComputeRegion[] = [
  { id: 'aws-us-east-1', role: 'primary', provider: 'lambda' },
  { id: 'aws-us-west-2', role: 'replica', provider: 'lambda' },
];

const modal = {
  provider: 'modal',
  modalAppName: 'my-worker-app',
  modalFunctionName: 'temporal_worker',
  modalEnvironment: 'main',
} as ComputeInitialValues;

const savedRegions = (): RegionComputeValues[] =>
  JSON.parse(screen.getByTestId('region-values').textContent ?? '[]');

const sectionHeader = (container: HTMLElement) =>
  container
    .querySelector('.rounded-lg.border-primary > .bg-surface-secondary')
    ?.textContent?.trim();

describe('ComputeProviderPerRegion with Modal', () => {
  it('saves Modal in the primary even when the primary toggle was off', () => {
    render(PerRegion, {
      namespace: 'default',
      regions,
      enabledRegionIds: ['aws-us-west-2'],
      initialRunsInPrimary: false,
      initialPrimary: modal,
    });

    const saved = savedRegions();
    expect(saved).toHaveLength(1);
    expect(saved[0].regionId).toBe('aws-us-east-1');
    expect(saved[0].values).toMatchObject({
      provider: 'modal',
      modalAppName: 'my-worker-app',
      modalFunctionName: 'temporal_worker',
      modalEnvironment: 'main',
    });
  });

  it('edits a Modal group saved only in the replica, in its own slot', () => {
    const { container } = render(PerRegion, {
      namespace: 'default',
      regions,
      enabledRegionIds: ['aws-us-west-2'],
      initialRunsInPrimary: false,
      initialPrimary: { provider: 'modal' } as ComputeInitialValues,
      initialReplica: modal,
      replicaGroup: { name: 'aws-us-west-2', scoped: true },
    });

    expect(
      container.querySelector<HTMLInputElement>('input[id$="modalAppName"]')
        ?.value,
    ).toBe('my-worker-app');
    const saved = savedRegions();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      regionId: 'aws-us-west-2',
      scoped: true,
      name: 'aws-us-west-2',
      values: { provider: 'modal', modalFunctionName: 'temporal_worker' },
    });
  });

  it('keeps a saved replica group that the Modal section does not show', () => {
    render(PerRegion, {
      namespace: 'default',
      regions,
      enabledRegionIds: ['aws-us-west-2'],
      initialPrimary: modal,
      initialReplica: { ...modal, modalFunctionName: 'replica_worker' },
      primaryGroup: { name: 'default', scoped: false },
      replicaGroup: { name: 'aws-us-west-2', scoped: true },
    });

    const saved = savedRegions();
    expect(saved).toHaveLength(2);
    expect(saved[0]).toMatchObject({
      regionId: 'aws-us-east-1',
      values: { modalFunctionName: 'temporal_worker' },
    });
    expect(saved[1]).toMatchObject({
      regionId: 'aws-us-west-2',
      scoped: true,
      name: 'aws-us-west-2',
      values: { provider: 'modal', modalFunctionName: 'replica_worker' },
    });
  });

  it('shows a server error with no region prefix in the Modal section', () => {
    const { container } = render(PerRegion, {
      namespace: 'default',
      regions,
      initialPrimary: modal,
      sectionServerError: 'unknown compute provider type "modal-function"',
    });

    expect(sectionHeader(container)).toBe('Modal');
    expect(
      screen.getByText('unknown compute provider type "modal-function"'),
    ).toBeTruthy();
  });
});
