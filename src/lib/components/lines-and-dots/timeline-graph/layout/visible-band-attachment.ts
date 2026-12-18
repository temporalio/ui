import type { Attachment } from 'svelte/attachments';

/** [top, bottom) of the visible area, in the element's own coordinates. */
export type VisibleBand = [number, number];

export interface VisibleBandAttachmentOptions {
  onVisibleBandChange: (band: VisibleBand) => void;
}

const STILL_FRAMES_BEFORE_IDLE = 8;

function findScrollParent(element: HTMLElement): HTMLElement | null {
  let ancestor = element.parentElement;
  while (ancestor) {
    const { overflowY } = getComputedStyle(ancestor);
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return ancestor;
    }
    ancestor = ancestor.parentElement;
  }
  return null;
}

/**
 * Reports the part of the element inside its scroll parent (or the window).
 * Samples every frame while scrolling, not on IntersectionObserver callbacks,
 * which the browser drops during fast scrolls, or on `scroll` events, which a
 * wheel fling coalesces. Idles once the band stops moving.
 */
export const createVisibleBandAttachment =
  ({
    onVisibleBandChange,
  }: VisibleBandAttachmentOptions): Attachment<HTMLElement> =>
  (element) => {
    const scroller = findScrollParent(element);
    let frameId: number | undefined;
    let lastTop = NaN;
    let lastHeight = NaN;
    let stillFrames = 0;

    const sample = () => {
      frameId = undefined;
      const viewTop = scroller ? scroller.getBoundingClientRect().top : 0;
      const viewHeight = scroller ? scroller.clientHeight : window.innerHeight;
      const top = viewTop - element.getBoundingClientRect().top;

      if (top !== lastTop || viewHeight !== lastHeight) {
        lastTop = top;
        lastHeight = viewHeight;
        stillFrames = 0;
        onVisibleBandChange([top, top + viewHeight]);
      } else {
        stillFrames++;
      }

      if (stillFrames < STILL_FRAMES_BEFORE_IDLE) {
        frameId = requestAnimationFrame(sample);
      }
    };

    const resumeSampling = () => {
      stillFrames = 0;
      if (frameId === undefined) {
        frameId = requestAnimationFrame(sample);
      }
    };

    sample();

    const listenersAbortController = new AbortController();
    const listenerOptions = {
      passive: true,
      signal: listenersAbortController.signal,
    };
    const scrollTarget: HTMLElement | Window = scroller ?? window;
    // `wheel` and `touchmove` cover flings whose `scroll` events are throttled.
    scrollTarget.addEventListener('scroll', resumeSampling, listenerOptions);
    scrollTarget.addEventListener('wheel', resumeSampling, listenerOptions);
    scrollTarget.addEventListener('touchmove', resumeSampling, listenerOptions);
    window.addEventListener('resize', resumeSampling, listenerOptions);

    return () => {
      listenersAbortController.abort();
      if (frameId !== undefined) {
        cancelAnimationFrame(frameId);
      }
    };
  };
