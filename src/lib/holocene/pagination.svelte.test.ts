import { flushSync, mount, unmount } from 'svelte';
import { describe, expect, it } from 'vitest';

import { page } from '$app/state';

import Pagination from './pagination.svelte';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??=
  ResizeObserverStub as unknown as typeof ResizeObserver;

describe('Pagination', () => {
  it('shows the last partial page when the URL points beyond it', () => {
    const previousUrl = page.url;
    page.url = new URL('http://localhost:3000/namespaces?page=3');
    const target = document.createElement('div');
    const component = mount(Pagination, {
      target,
      props: {
        items: Array.from({ length: 105 }, (_, i) => i + 1),
        itemsPerPage: 100,
        pageSizeSelectLabel: 'Per page',
        previousButtonLabel: 'Previous',
        nextButtonLabel: 'Next',
        'aria-label': 'Namespaces pagination',
      },
    });

    try {
      flushSync();

      expect(target.querySelector('nav p')?.textContent?.trim()).toBe(
        '101–105 of 105',
      );
      expect(
        target.querySelector<HTMLButtonElement>('button[aria-label="Next"]')
          ?.disabled,
      ).toBe(true);
    } finally {
      void unmount(component);
      page.url = previousUrl;
    }
  });
});
