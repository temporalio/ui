import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ConfigurableTableHeadersModel } from './configurable-table-headers-model';

import ConfigurableTableHeadersDrawer from './configurable-table-headers-drawer.svelte';

let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
});

const render = (model: Partial<ConfigurableTableHeadersModel> = {}) => {
  component = mount(ConfigurableTableHeadersDrawer, {
    target: document.body,
    props: {
      open: true,
      title: 'Workflows',
      id: 'workflows-table-configuration-drawer',
      model: {
        inView: [],
        available: [],
        onAdd: vi.fn(),
        onRemove: vi.fn(),
        onMove: vi.fn(),
        ...model,
      },
    },
  });
  flushSync();
  return document.querySelector<HTMLButtonElement>(
    '[data-testid="reset-columns-button"]',
  );
};

describe('ConfigurableTableHeadersDrawer', () => {
  it('resets the columns when the model supports it', () => {
    const onReset = vi.fn();

    render({ onReset })?.click();

    expect(onReset).toHaveBeenCalledOnce();
  });

  it('disables the reset button when there is nothing to reset', () => {
    const onReset = vi.fn();

    const button = render({ onReset, resetDisabled: true });
    button?.click();

    expect(button?.disabled).toBe(true);
    expect(onReset).not.toHaveBeenCalled();
  });

  it('hides the reset button when the model does not support it', () => {
    expect(render()).toBeNull();
  });
});
