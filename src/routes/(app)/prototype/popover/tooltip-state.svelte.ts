// PROTOTYPE (throwaway, do not merge)
import type { Placement } from '@floating-ui/dom';

import { mergeProps, PopoverState } from './popover-state.svelte';

const OPEN_DELAY_MS = 500;
const CLOSE_GRACE_MS = 150;

export class TooltipState {
  popover: PopoverState;
  private _openTimer: ReturnType<typeof setTimeout> | undefined;
  private _closeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    getOptions: () => { id: string; label?: string; placement?: Placement },
  ) {
    this.popover = new PopoverState(() => ({
      ...getOptions(),
      placement: getOptions().placement ?? 'top',
      isLayer: false,
      offsetPx: 6,
    }));

    $effect(() => {
      if (!this.popover.isShown) {
        return;
      }
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          this._close('Escape (consumed)');
        }
      };
      document.addEventListener('keydown', onKeyDown, true);
      return () => document.removeEventListener('keydown', onKeyDown, true);
    });
  }

  private _open(reason: string, delay: number) {
    clearTimeout(this._closeTimer);
    clearTimeout(this._openTimer);
    if (delay === 0) {
      this.popover.requestOpenChange(true, reason);
      return;
    }
    this._openTimer = setTimeout(
      () => this.popover.requestOpenChange(true, reason),
      delay,
    );
  }

  private _close(reason: string, delay = 0) {
    clearTimeout(this._openTimer);
    clearTimeout(this._closeTimer);
    if (delay === 0) {
      this.popover.requestOpenChange(false, reason);
      return;
    }
    this._closeTimer = setTimeout(
      () => this.popover.requestOpenChange(false, reason),
      delay,
    );
  }

  getTriggerProps<const CallerProps extends object = {}>(
    callerProps?: CallerProps,
  ) {
    const tooltipProps = {
      'aria-describedby': this.popover.floatingId,
      onpointerenter: () => this._open('hover', OPEN_DELAY_MS),
      onpointerleave: () => this._close('pointer left', CLOSE_GRACE_MS),
      onfocus: (event: FocusEvent) => {
        if ((event.target as HTMLElement).matches(':focus-visible')) {
          this._open('focus', 0);
        }
      },
      onblur: () => this._close('blur'),
      onpointerdown: () => this._close('trigger pressed'),
    };
    return this.popover.getTriggerProps(
      mergeProps(tooltipProps, (callerProps ?? {}) as Record<string, unknown>),
    ) as CallerProps;
  }

  getFloatingProps<const CallerProps extends object = {}>(
    callerProps?: CallerProps,
  ) {
    const tooltipProps = {
      role: 'tooltip',
      onpointerenter: () => clearTimeout(this._closeTimer),
      onpointerleave: () => this._close('pointer left tooltip', CLOSE_GRACE_MS),
    };
    return this.popover.getFloatingProps(
      mergeProps(tooltipProps, (callerProps ?? {}) as Record<string, unknown>),
    ) as CallerProps;
  }
}
