import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Harness from './select-portal-harness.svelte';

type ObserverCallback = (entries: { isIntersecting: boolean }[]) => void;

let observerCallbacks: ObserverCallback[] = [];

class FakeIntersectionObserver {
  constructor(callback: ObserverCallback) {
    observerCallbacks.push(callback);
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const setAnchorVisible = (isIntersecting: boolean) => {
  observerCallbacks.forEach((callback) => callback([{ isIntersecting }]));
  flushSync();
};

describe('Select usePortal', () => {
  let target: HTMLDivElement;
  let component: ReturnType<typeof mount> | undefined;

  const render = (usePortal: boolean) => {
    component = mount(Harness, { target, props: { usePortal } });
    flushSync();
  };

  const openMenu = () => {
    target.querySelector<HTMLButtonElement>('button')?.click();
    flushSync();
  };

  const listbox = () => document.getElementById('role-select');
  const expanded = () =>
    target.querySelector('button')?.getAttribute('aria-expanded');

  beforeEach(() => {
    observerCallbacks = [];
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    vi.stubGlobal('ResizeObserver', NoopObserver);
    Object.defineProperty(Element.prototype, 'animate', {
      configurable: true,
      value: () => ({ cancel() {} }) as Animation,
    });
    target = document.createElement('div');
    document.body.appendChild(target);
  });

  afterEach(() => {
    if (component) unmount(component);
    component = undefined;
    target.remove();
    vi.unstubAllGlobals();
  });

  it('renders the menu inside the scroll box by default', () => {
    render(false);
    openMenu();

    const scrollBox = target.querySelector('[data-testid="scroll-box"]');
    expect(listbox()).not.toBeNull();
    expect(scrollBox?.contains(listbox())).toBe(true);
  });

  it('renders the menu outside the scroll box with usePortal', () => {
    render(true);
    openMenu();

    const scrollBox = target.querySelector('[data-testid="scroll-box"]');
    expect(listbox()).not.toBeNull();
    expect(scrollBox?.contains(listbox())).toBe(false);
  });

  it('closes the menu when its anchor scrolls out of view with usePortal', () => {
    render(true);
    openMenu();
    expect(expanded()).toBe('true');

    setAnchorVisible(false);
    expect(expanded()).toBe('false');

    setAnchorVisible(true);
    expect(expanded()).toBe('false');
  });

  it('keeps the menu open when its anchor scrolls out of view without usePortal', () => {
    render(false);
    openMenu();

    setAnchorVisible(false);
    expect(expanded()).toBe('true');
  });
});
