import { fireEvent, render, screen } from '@testing-library/svelte';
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

describe('ComputeProviderPerRegion with a replica on the catch-all', () => {
  const ARN_A = 'arn:aws:lambda:us-east-1:123456789012:function:a';
  const ARN_B = 'arn:aws:lambda:us-east-1:123456789012:function:b';
  const saved: ComputeInitialValues = {
    provider: 'lambda',
    lambdaArn: ARN_A,
    iamRoleArn: 'arn:aws:iam::123456789012:role/a',
  };
  const lambdaRegions: ComputeRegion[] = [
    { ...regions[0], providerRegion: 'us-east-1' },
    { ...regions[1], providerRegion: 'us-west-2' },
  ];
  const renderCatchAll = () =>
    render(PerRegion, {
      namespace: 'default',
      regions: lambdaRegions,
      enabledRegionIds: ['aws-us-west-2'],
      initialPrimary: saved,
      initialReplica: saved,
      primaryGroup: { name: 'default', scoped: false },
      replicaGroup: { name: 'aws-us-west-2', scoped: true, onCatchAll: true },
    });
  const input = (container: HTMLElement, id: string) =>
    container.querySelector<HTMLInputElement>(`#${id}`)!;

  it('saves only the catch-all while the replica follows the primary', () => {
    renderCatchAll();
    const regionsSaved = savedRegions();
    expect(regionsSaved).toHaveLength(1);
    expect(regionsSaved[0]).toMatchObject({
      regionId: 'aws-us-east-1',
      scoped: false,
      name: 'default',
    });
  });

  it("shows and runs the primary's new resource after a primary edit", async () => {
    const { container } = renderCatchAll();
    await fireEvent.input(input(container, 'aws-us-east-1-lambdaArn'), {
      target: { value: ARN_B },
    });
    await fireEvent.input(input(container, 'aws-us-east-1-iamRoleArn'), {
      target: { value: 'arn:aws:iam::123456789012:role/b' },
    });

    expect(input(container, 'replica-lambdaArn').value).toBe(ARN_B);
    const regionsSaved = savedRegions();
    expect(regionsSaved).toHaveLength(1);
    expect(regionsSaved[0].values.lambdaArn).toBe(ARN_B);
  });

  it('gives the replica its own scoped group once it is edited', async () => {
    const { container } = renderCatchAll();
    const westArn = 'arn:aws:lambda:us-west-2:123456789012:function:a';
    await fireEvent.input(input(container, 'replica-lambdaArn'), {
      target: { value: westArn },
    });

    const regionsSaved = savedRegions();
    expect(regionsSaved).toHaveLength(2);
    expect(regionsSaved[1]).toMatchObject({
      regionId: 'aws-us-west-2',
      scoped: true,
      name: 'aws-us-west-2',
      values: { lambdaArn: westArn },
    });
  });

  it('scopes the primary to its region with the replica off', () => {
    render(PerRegion, {
      namespace: 'default',
      regions: lambdaRegions,
      enabledRegionIds: [],
      initialPrimary: saved,
    });
    expect(savedRegions()).toEqual([
      expect.objectContaining({ regionId: 'aws-us-east-1', scoped: true }),
    ]);
  });
});
