import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Harness from './select-portal-harness.svelte';

type ObserverCallback = (entries: { isIntersecting: boolean }[]) => void;

let observers: FakeIntersectionObserver[] = [];

class FakeIntersectionObserver {
  targets: Element[] = [];
  constructor(public callback: ObserverCallback) {
    observers.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
    queueMicrotask(() =>
      this.callback([{ isIntersecting: target.isConnected }]),
    );
  }
  unobserve() {}
  disconnect() {
    observers = observers.filter((observer) => observer !== this);
  }
}

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const settle = async () => {
  for (let i = 0; i < 5; i++) {
    await tick();
    await Promise.resolve();
  }
  flushSync();
};

const setAnchorVisible = async (isIntersecting: boolean) => {
  observers.forEach((observer) => observer.callback([{ isIntersecting }]));
  await settle();
};

describe('Select usePortal', () => {
  let target: HTMLDivElement;
  let component: ReturnType<typeof mount> | undefined;

  const render = async (usePortal: boolean, id = 'role') => {
    component = mount(Harness, { target, props: { usePortal, id } });
    await settle();
  };

  const button = () => target.querySelector<HTMLButtonElement>('button');
  const input = () => target.querySelector<HTMLInputElement>('input');
  const expanded = () => button()?.getAttribute('aria-expanded');
  const listbox = (id = 'role') =>
    document.querySelector<HTMLElement>(
      `[role="listbox"][id="${id.replace(/"/g, '\\"')}-select"]`,
    );
  const isShown = (element: HTMLElement | null) =>
    !!element && !element.closest<HTMLElement>('[style*="display: none"]');

  const openMenu = async () => {
    button()?.click();
    await settle();
  };

  beforeEach(() => {
    observers = [];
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

  it('renders the menu inside the scroll box by default', async () => {
    await render(false);
    await openMenu();

    const scrollBox = target.querySelector('[data-testid="scroll-box"]');
    expect(scrollBox?.contains(listbox())).toBe(true);
  });

  it('shows the selected label with usePortal', async () => {
    await render(true);

    expect(input()?.value).toBe('Read');
  });

  it('opens the menu outside the scroll box with usePortal', async () => {
    await render(true);
    await openMenu();

    const scrollBox = target.querySelector('[data-testid="scroll-box"]');
    expect(isShown(listbox())).toBe(true);
    expect(scrollBox?.contains(listbox())).toBe(false);
  });

  it('reopens the menu after a pick with usePortal', async () => {
    await render(true);
    await openMenu();

    listbox()?.querySelectorAll<HTMLElement>('[role="option"]')[1]?.click();
    await settle();
    expect(input()?.value).toBe('Write');
    expect(expanded()).toBe('false');

    await openMenu();
    expect(expanded()).toBe('true');
    expect(isShown(listbox())).toBe(true);
  });

  it('opens the menu when the id has a quote with usePortal', async () => {
    const id = 'Eng "Core"-permission';
    await render(true, id);
    await openMenu();

    const scrollBox = target.querySelector('[data-testid="scroll-box"]');
    expect(isShown(listbox(id))).toBe(true);
    expect(scrollBox?.contains(listbox(id))).toBe(false);
  });

  it('closes the menu when its anchor scrolls out of view with usePortal', async () => {
    await render(true);
    await openMenu();
    expect(expanded()).toBe('true');

    await setAnchorVisible(false);
    expect(expanded()).toBe('false');

    await setAnchorVisible(true);
    expect(expanded()).toBe('false');
  });

  it('keeps the menu open when its anchor scrolls out of view without usePortal', async () => {
    await render(false);
    await openMenu();

    await setAnchorVisible(false);
    expect(expanded()).toBe('true');
  });
});
