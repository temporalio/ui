import { type ComponentProps, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import '$lib/test-utilities/jsdom-browser-apis';

import Tooltip from './tooltip.svelte';

let component: ReturnType<typeof mount> | undefined;

const renderTooltip = (props: Record<string, unknown> = {}) => {
  const target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(Tooltip, {
    target,
    props: { text: 'Tooltip text', show: true, ...props } as ComponentProps<
      typeof Tooltip
    >,
  });
  flushSync();
  return target.querySelector<HTMLElement>('[data-testid="tooltip-caret"]');
};

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
});

describe('Tooltip caret', () => {
  it.each([
    ['top', 'top'],
    ['topLeft', 'top-left'],
    ['topRight', 'top-right'],
    ['bottom', 'bottom'],
    ['bottomLeft', 'bottom-left'],
    ['bottomRight', 'bottom-right'],
    ['left', 'left'],
    ['right', 'right'],
  ])('points at the trigger when positioned %s', (prop, position) => {
    const caret = renderTooltip({ [prop]: true });

    expect(caret?.dataset.position).toBe(position);
    expect(caret?.getAttribute('aria-hidden')).toBe('true');
  });

  it('sits inside the tooltip box so it inherits its background', () => {
    const caret = renderTooltip({ top: true });

    expect(caret?.closest('[role="tooltip"]')).not.toBeNull();
    expect(caret?.parentElement?.classList.contains('bg-neutral-7')).toBe(true);
  });

  it('is left out when the tooltip has no position', () => {
    expect(renderTooltip()).toBeNull();
  });
});
