import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '$lib/test-utilities/jsdom-browser-apis';

import type { NexusEndpoint } from '$lib/types/nexus';

import NexusCreateEndpoint from './nexus-create-endpoint.svelte';
import NexusEditEndpoint from './nexus-edit-endpoint.svelte';

const endpoint = {
  id: 'endpoint-id',
  spec: {
    name: 'my-endpoint',
    allowedCallerNamespaces: ['caller-a'],
    target: { worker: { namespace: 'handler', taskQueue: 'queue' } },
  },
} as unknown as NexusEndpoint;

const callerNamespaceList = [
  { namespace: 'caller-a' },
  { namespace: 'caller-b' },
];

let component: ReturnType<typeof mount> | undefined;

const renderEdit = (props: Record<string, unknown> = {}) => {
  const target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(NexusEditEndpoint, {
    target,
    props: {
      endpoint,
      callerNamespaceList,
      onUpdate: vi.fn(),
      onDelete: vi.fn(),
      ...props,
    },
  });
  flushSync();
  return target;
};

const openCallerOptions = async (target: HTMLElement) => {
  const input = target.querySelector<HTMLInputElement>(
    '#caller-namespace-filter-menu',
  );
  input?.focus();
  input?.click();
  flushSync();
  await tick();
  return [...target.querySelectorAll<HTMLElement>('[role="option"]')].filter(
    (option) => option.textContent?.includes('caller-'),
  );
};

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
});

describe('NexusEditEndpoint', () => {
  it('titles the page with the endpoint name', () => {
    const target = renderEdit();

    expect(target.querySelector('h1')?.textContent?.trim()).toBe(
      'Edit my-endpoint',
    );
  });

  it('disables the name and describes why to screen readers', () => {
    const target = renderEdit();

    const input = target.querySelector<HTMLInputElement>('#name');
    expect(input?.disabled).toBe(true);
    expect(input?.value).toBe('my-endpoint');

    const describedBy = input?.getAttribute('aria-describedby');
    expect(describedBy).toBe('name-not-editable');
    expect(document.getElementById('name-not-editable')?.textContent).toContain(
      'Endpoint name cannot be edited.',
    );
  });

  it('anchors the name tooltip to the input, not its label', () => {
    const target = renderEdit();

    const input = target.querySelector<HTMLInputElement>('#name');
    const tooltipWrapper = input?.closest('.wrapper');
    const visibleLabel = [...target.querySelectorAll('label')].find(
      (label) =>
        label.textContent?.includes('Endpoint Name') &&
        !label.classList.contains('sr-only'),
    );

    expect(visibleLabel?.getAttribute('aria-hidden')).toBe('true');
    expect(tooltipWrapper?.contains(visibleLabel ?? null)).toBe(false);
    expect(
      target.querySelector('label[for="name"]')?.classList.contains('sr-only'),
    ).toBe(true);
  });

  it('renders afterDescription with the current target and callers', () => {
    const afterDescription = createRawSnippet(
      (
        selection: () => {
          targetNamespace: string;
          allowedCallerNamespaces: string[];
        },
      ) => ({
        render: () =>
          `<p data-testid="after-description">${selection().targetNamespace}: ${selection().allowedCallerNamespaces.join(',')}</p>`,
      }),
    );

    const target = renderEdit({ isCloud: true, afterDescription });

    expect(
      target.querySelector('[data-testid="after-description"]')?.textContent,
    ).toBe('handler: caller-a');
  });

  it('adds a secondary line to caller options from callerNamespaceDescription', async () => {
    const callerNamespaceDescription = vi.fn(
      ({
        namespace,
        targetNamespace,
      }: {
        namespace: string;
        targetNamespace: string;
      }) => `${targetNamespace} limit for ${namespace}`,
    );

    const target = renderEdit({ isCloud: true, callerNamespaceDescription });
    const options = await openCallerOptions(target);

    expect(options.map((option) => option.textContent?.trim())).toEqual([
      expect.stringContaining('handler limit for caller-a'),
      expect.stringContaining('handler limit for caller-b'),
    ]);
  });
});

describe('NexusCreateEndpoint', () => {
  it('renders the form as before when no hooks are passed', async () => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    component = mount(NexusCreateEndpoint, {
      target,
      props: { onCreate: vi.fn(), callerNamespaceList, isCloud: true },
    });
    flushSync();

    const input = target.querySelector<HTMLInputElement>('#name');
    expect(input?.disabled).toBe(false);
    expect(input?.getAttribute('aria-describedby')).not.toBe(
      'name-not-editable',
    );
    expect(document.getElementById('name-not-editable')).toBeNull();

    const options = await openCallerOptions(target);
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      'caller-a',
      'caller-b',
    ]);
  });
});
