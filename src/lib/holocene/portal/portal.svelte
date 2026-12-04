<script lang="ts">
  import { on } from 'svelte/events';
  import { scale } from 'svelte/transition';

  import { untrack } from 'svelte';
  import { twMerge as merge } from 'tailwind-merge';

  import { portal } from './portal-action';
  import {
    calculatePosition,
    getElementRect,
    hasMoved,
  } from './position-calculator';
  import type { PortalProps } from './types';

  let {
    anchor,
    open = true,
    position = 'bottom',
    offset = {},
    target = document.body,
    hideWhenAnchorHidden = true,
    scrollContainer = window,
    flipOnCollision = true,
    onAncestorScroll,
    keepMounted = false,
    class: className = '',
    children,
  }: PortalProps = $props();

  let portalElement = $state<HTMLElement | undefined>(undefined);
  let isVisible = $state(true);
  let positionX = $state(0);
  let positionY = $state(0);
  let anchorElement = $state<HTMLElement | null>(null);
  let scrollContainerElement = $state<HTMLElement | Window>(window);
  let rafId: number | null = null;
  let needsUpdate = false;

  const shouldShowPortal = $derived(
    open && anchorElement && (!hideWhenAnchorHidden || isVisible),
  );

  $effect(function resolveAnchorElement() {
    if (typeof anchor === 'string') {
      anchorElement = document.getElementById(anchor) as HTMLElement | null;
    } else {
      anchorElement = anchor;
    }
  });

  $effect(function resolveScrollContainerElement() {
    if (typeof scrollContainer === 'string') {
      const element = document.getElementById(
        scrollContainer,
      ) as HTMLElement | null;
      scrollContainerElement = element || window;
    } else {
      scrollContainerElement = scrollContainer;
    }
  });

  $effect(function updateAnchorVisibility() {
    if (!anchorElement || !hideWhenAnchorHidden) {
      isVisible = true;
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isVisible = entry.isIntersecting;
      },
      {
        threshold: 0,
        root:
          scrollContainerElement !== window
            ? (scrollContainerElement as HTMLElement)
            : null,
      },
    );

    observer.observe(anchorElement);

    return () => {
      observer.disconnect();
    };
  });

  function updatePosition() {
    if (!portalElement || !anchorElement) return;

    const anchorRect = getElementRect(anchorElement);
    const portalRect = getElementRect(portalElement);

    const containerRect =
      scrollContainerElement !== window
        ? getElementRect(scrollContainerElement as HTMLElement)
        : undefined;

    const result = calculatePosition(
      anchorRect,
      portalRect,
      position,
      offset,
      flipOnCollision,
      containerRect,
    );

    const roundedX = Math.round(result.x);
    const roundedY = Math.round(result.y);

    if (positionX !== roundedX) positionX = roundedX;
    if (positionY !== roundedY) positionY = roundedY;
  }

  function scheduleUpdate() {
    needsUpdate = true;
  }

  function getScrollableAncestors(element: HTMLElement): Set<EventTarget> {
    const ancestors = new Set<EventTarget>([document]);
    let parent = element.parentElement;

    while (parent) {
      const { overflow, overflowX, overflowY } =
        window.getComputedStyle(parent);
      const isScrollable = [overflow, overflowX, overflowY].some(
        (val) => val === 'auto' || val === 'scroll' || val === 'overlay',
      );

      if (isScrollable) ancestors.add(parent);
      parent = parent.parentElement;
    }

    return ancestors;
  }

  function setupPositioning(element: HTMLElement) {
    if (!anchorElement) return;

    const anchorEl = anchorElement;

    untrack(() => updatePosition());

    let lastAnchorRect = getElementRect(anchorEl);

    const tick = () => {
      rafId = requestAnimationFrame(tick);

      if (!anchorEl.isConnected) return;

      const anchorRect = getElementRect(anchorEl);

      if (needsUpdate || hasMoved(anchorRect, lastAnchorRect)) {
        needsUpdate = false;
        lastAnchorRect = anchorRect;
        updatePosition();
      }
    };

    rafId = requestAnimationFrame(tick);

    const resizeObserver = new ResizeObserver(() => {
      scheduleUpdate();
    });

    resizeObserver.observe(element);
    resizeObserver.observe(anchorEl);

    const scrollableAncestors = getScrollableAncestors(anchorEl);

    const scrollCleanup = on(
      document,
      'scroll',
      (event) => {
        if (event.target && scrollableAncestors.has(event.target)) {
          scheduleUpdate();
          onAncestorScroll?.();
        }
      },
      { passive: true, capture: true },
    );

    const resizeCleanup = on(window, 'resize', scheduleUpdate, {
      passive: true,
    });

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      needsUpdate = false;
      resizeObserver.disconnect();
      scrollCleanup();
      resizeCleanup();
    };
  }
</script>

{#if keepMounted}
  <div
    bind:this={portalElement}
    use:portal={target}
    {@attach shouldShowPortal ? setupPositioning : undefined}
    class="pointer-events-auto fixed left-0 top-0 z-100"
    style:display={shouldShowPortal ? null : 'none'}
    style:transform="translate({positionX}px, {positionY}px)"
    style:will-change="transform"
  >
    <div class={merge(className)}>
      {@render children()}
    </div>
  </div>
{:else if shouldShowPortal}
  <div
    bind:this={portalElement}
    use:portal={target}
    {@attach setupPositioning}
    class="pointer-events-auto fixed left-0 top-0 z-100"
    style:transform="translate({positionX}px, {positionY}px)"
    style:will-change="transform"
  >
    <div
      class={merge(className)}
      transition:scale={{ duration: 100, start: 0.95, opacity: 0 }}
    >
      {@render children()}
    </div>
  </div>
{/if}
