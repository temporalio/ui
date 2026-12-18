// Browser APIs jsdom lacks, loaded for every component test. matchMedia
// reports reduced motion, and animations finish at once. Defined directly
// rather than with vi.stubGlobal so a test's vi.unstubAllGlobals() restores
// them instead of removing them, and writable so a test can swap in a spy.
const defineGlobal = (name: string, value: unknown) => {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    writable: true,
    value,
  });
};

defineGlobal('matchMedia', (query: string) => ({
  matches: query.includes('reduce'),
  media: query,
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
}));

Object.defineProperty(Element.prototype, 'animate', {
  configurable: true,
  writable: true,
  value: () => {
    const animation = {
      cancel: () => {},
      finished: Promise.resolve(),
      set onfinish(callback: () => void) {
        queueMicrotask(callback);
      },
    };
    return animation;
  },
});

Object.defineProperty(Element.prototype, 'scrollIntoView', {
  configurable: true,
  writable: true,
  value: () => {},
});

Object.defineProperty(SVGElement.prototype, 'beginElement', {
  configurable: true,
  writable: true,
  value: () => {},
});

Object.defineProperties(HTMLDialogElement.prototype, {
  showModal: {
    configurable: true,
    writable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    },
  },
  close: {
    configurable: true,
    writable: true,
    value(this: HTMLDialogElement) {
      this.open = false;
    },
  },
});

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

defineGlobal('ResizeObserver', NoopObserver);
defineGlobal('IntersectionObserver', NoopObserver);
