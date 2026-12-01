import { readable } from 'svelte/store';

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { goto } from '$app/navigation';

import { type CoreUser, CoreUserKey } from '$lib/models/core-user';
import { routeForTimeline } from '$lib/utilities/route-for';

import WorkflowExecutionChain from './workflow-execution-chain.svelte';

vi.mock('$app/navigation', () => ({
  goto: vi.fn(),
}));

vi.mock('./workflow-execution-chain-content.svelte', async () => ({
  default: (
    await import('./workflow-execution-chain-content-test-double.svelte')
  ).default,
}));

let component: ReturnType<typeof mount> | undefined;

const mountChainPage = ({
  isExecutionChainPageDisabled,
}: {
  isExecutionChainPageDisabled: boolean;
}) => {
  const coreUser: CoreUser = {
    namespaceWriteDisabled: () => false,
    isActivityCommandsDisabled: false,
    isExecutionChainPageDisabled,
  };
  const target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(WorkflowExecutionChain, {
    target,
    props: {
      namespace: 'default',
      workflowId: 'workflow-id',
      firstRunId: 'first-run-id',
    },
    context: new Map([[CoreUserKey, readable(coreUser)]]),
  });
  flushSync();
  return target;
};

afterEach(() => {
  if (component) {
    unmount(component);
    component = undefined;
  }
  document.body.innerHTML = '';
  vi.mocked(goto).mockClear();
});

describe('WorkflowExecutionChain page guard', () => {
  it('renders the chain when the chain page is enabled', () => {
    const target = mountChainPage({ isExecutionChainPageDisabled: false });

    expect(
      target.querySelector('[data-testid="chain-content-test-double"]'),
    ).not.toBeNull();
    expect(goto).not.toHaveBeenCalled();
  });

  it('redirects to the first run timeline when the chain page is disabled', () => {
    const target = mountChainPage({ isExecutionChainPageDisabled: true });

    expect(
      target.querySelector('[data-testid="chain-content-test-double"]'),
    ).toBeNull();
    expect(goto).toHaveBeenCalledWith(
      routeForTimeline({
        namespace: 'default',
        workflow: 'workflow-id',
        run: 'first-run-id',
      }),
      { replaceState: true },
    );
  });
});
