import { render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';

import '$lib/test-utilities/jsdom-browser-apis';

import type { ComputeProviderValue } from './compute-providers';
import type { ComputeRegion, PreviewFields } from './multi-region';

import SingleRegionCompute from './single-region-compute.svelte';

const region: ComputeRegion = {
  id: 'aws-us-east-1',
  role: 'primary',
  provider: 'lambda',
};

const values: PreviewFields = {
  lambdaArn: '',
  agentCoreEndpointArn: '',
  gcpWorkerPool: '',
  iamRoleArn: '',
  gcpServiceAccount: '',
  modalFunctionName: '',
};

const fields = createRawSnippet(() => ({
  render: () => '<input id="provider-field" />',
}));

const renderFor = (
  provider: ComputeProviderValue,
  options: { regions?: ComputeRegion[]; serverError?: string } = {},
) =>
  render(SingleRegionCompute, {
    provider,
    values,
    namespace: 'default',
    fields,
    ...options,
  });

const sectionHeader = (container: HTMLElement) =>
  container
    .querySelector('.rounded-lg.border-primary > .bg-surface-secondary')
    ?.textContent?.trim();

const headings = (container: HTMLElement) =>
  [...container.querySelectorAll('h2')].map((h) => h.textContent?.trim());

describe('SingleRegionCompute', () => {
  it('gives Modal one section headed Modal, with no region layout', () => {
    const { container } = renderFor('modal', { regions: [region] });

    expect(sectionHeader(container)).toBe('Modal');
    expect(headings(container)).not.toContain('Region');
    expect(container.querySelector('#provider-field')).toBeTruthy();
  });

  it('shows the server error in the Modal section', () => {
    renderFor('modal', {
      serverError: 'unknown compute provider type "modal-function"',
    });

    expect(
      screen.getByText('unknown compute provider type "modal-function"'),
    ).toBeTruthy();
  });

  it('keeps the region layout for a regional provider', () => {
    const { container } = renderFor('lambda', {
      regions: [region],
      serverError: 'should not show here',
    });

    expect(headings(container)).toContain('Region');
    expect(container.querySelector('#provider-field')).toBeTruthy();
    expect(screen.queryByText('should not show here')).toBeNull();
  });
});
