import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import type { NexusEndpoint } from '$lib/types/nexus';

import NexusEndpointPage from './nexus-endpoint.svelte';

const endpoint = {
  id: 'endpoint-id',
  spec: {
    name: 'my-endpoint',
    allowedCallerNamespaces: ['caller-a', 'caller-b'],
    target: { worker: { namespace: 'handler', taskQueue: 'queue' } },
  },
} as unknown as NexusEndpoint;

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??=
  ResizeObserverStub as unknown as typeof ResizeObserver;

let component: ReturnType<typeof mount> | undefined;

const renderPage = (props: Record<string, unknown> = {}) => {
  const target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(NexusEndpointPage, {
    target,
    props: { endpoint, ...props },
  });
  flushSync();
  return target;
};

const headerCells = (target: HTMLElement) =>
  [...target.querySelectorAll('#allowed-caller-namespaces thead th')].map(
    (th) => th.textContent?.trim(),
  );

const rowCells = (target: HTMLElement) =>
  [...target.querySelectorAll('#allowed-caller-namespaces tbody tr')].map(
    (tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent?.trim()),
  );

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
});

describe('NexusEndpoint', () => {
  it('renders only the Name column without caller snippets', () => {
    const target = renderPage();

    expect(headerCells(target)).toEqual(['Name']);
    expect(rowCells(target)).toEqual([['caller-a'], ['caller-b']]);
  });

  it('adds caller columns from allowedCallerHeaders and allowedCallerCells', () => {
    const allowedCallerHeaders = createRawSnippet(() => ({
      render: () => '<th>Rate Limit</th>',
    }));
    const allowedCallerCells = createRawSnippet((namespace: () => string) => ({
      render: () => `<td>${namespace()} limit</td>`,
    }));

    const target = renderPage({ allowedCallerHeaders, allowedCallerCells });

    expect(headerCells(target)).toEqual(['Name', 'Rate Limit']);
    expect(rowCells(target)).toEqual([
      ['caller-a', 'caller-a limit'],
      ['caller-b', 'caller-b limit'],
    ]);
  });

  it('renders allowedCallerActions in the Allowed Caller Namespaces header', () => {
    const allowedCallerActions = createRawSnippet(() => ({
      render: () => '<a href="/limits">Manage caller rate limits</a>',
    }));

    const target = renderPage({ allowedCallerActions });

    const link = target.querySelector('a[href="/limits"]');
    expect(link?.textContent).toBe('Manage caller rate limits');
    expect(link?.closest('div')?.parentElement?.textContent).toContain(
      'Allowed Caller Namespaces',
    );
  });
});
