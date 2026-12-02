// PROTOTYPE (throwaway, do not merge): rough PopoverState for the
// "Headless vs styled baseline" wayfinder ticket.
import { createAttachmentKey } from 'svelte/attachments';

import {
  autoUpdate,
  computePosition,
  flip,
  hide,
  offset,
  type Placement,
  shift,
  size,
} from '@floating-ui/dom';

export type PopoverOptions = {
  id: string;
  label?: string;
  placement?: Placement;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  isLayer?: boolean;
  toggleOnTriggerClick?: boolean;
  offsetPx?: number;
};

type AnyProps = Record<string | symbol, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LooseProps = Record<string | symbol, any>;

export type DebugEvent = {
  time: string;
  label: string;
  requested: boolean;
  reason: string;
  outcome: string;
};

export const debug = $state({
  registry: [] as PopoverState[],
  events: [] as DebugEvent[],
});

function logEvent(event: Omit<DebugEvent, 'time'>) {
  const time = new Date().toISOString().slice(17, 23);
  debug.events = [{ time, ...event }, ...debug.events].slice(0, 40);
}

export function mergeProps(primitiveProps: AnyProps, callerProps: AnyProps) {
  const merged: AnyProps = { ...primitiveProps };
  for (const key of Reflect.ownKeys(callerProps)) {
    const callerValue = callerProps[key];
    const primitiveValue = primitiveProps[key];
    if (typeof key === 'symbol') {
      merged[key] = callerValue;
      continue;
    }
    if (
      key.startsWith('on') &&
      typeof callerValue === 'function' &&
      typeof primitiveValue === 'function'
    ) {
      merged[key] = (event: Event) => {
        callerValue(event);
        if (event?.defaultPrevented) {
          return;
        }
        primitiveValue(event);
      };
      continue;
    }
    if (key === 'style') {
      merged.style = [callerValue, primitiveValue].filter(Boolean).join(';');
      continue;
    }
    if (key === 'id' || key === 'popover' || key === 'popovertarget') {
      continue;
    }
    merged[key] = callerValue;
  }
  return merged;
}

const openLayerOrder: PopoverState[] = [];

export class PopoverState {
  private _getOptions: () => PopoverOptions;
  private _internalOpen = $state(false);
  private _triggerElement = $state<HTMLElement | null>(null);
  private _anchorElement = $state<HTMLElement | null>(null);
  private _floatingElement = $state<HTMLElement | null>(null);
  private _position = $state({
    x: 0,
    y: 0,
    placement: 'bottom' as Placement,
    hidden: false,
    availableWidth: 0,
    availableHeight: 0,
    anchorWidth: 0,
  });
  private _pointerDownOutside = false;
  private _triggerAttachmentKey = createAttachmentKey();
  private _anchorAttachmentKey = createAttachmentKey();
  private _floatingAttachmentKey = createAttachmentKey();

  parent = $state<PopoverState | null>(null);

  constructor(getOptions: () => PopoverOptions) {
    this._getOptions = getOptions;
    this._internalOpen = getOptions().defaultOpen ?? false;
    debug.registry.push(this);

    $effect(() => {
      return () => {
        debug.registry = debug.registry.filter((state) => state !== this);
      };
    });

    $effect.pre(() => {
      const floatingElement = this._floatingElement;
      const shown = this.isShown;
      if (!floatingElement) {
        return;
      }
      if (shown && !floatingElement.matches(':popover-open')) {
        floatingElement.showPopover();
        if (this.isLayer) {
          openLayerOrder.push(this);
        }
        return;
      }
      if (!shown && floatingElement.matches(':popover-open')) {
        const focusWasInside = floatingElement.contains(document.activeElement);
        floatingElement.hidePopover();
        if (openLayerOrder.includes(this)) {
          openLayerOrder.splice(openLayerOrder.indexOf(this), 1);
        }
        if (focusWasInside) {
          this._triggerElement?.focus();
        }
      }
    });

    $effect(() => {
      if (this.parent && !this.parent.isShown && this.open) {
        this.requestOpenChange(false, 'parent closed');
      }
    });

    $effect(() => {
      const anchorElement = this._anchorElement ?? this._triggerElement;
      const floatingElement = this._floatingElement;
      if (!this.isShown || !anchorElement || !floatingElement) {
        return;
      }
      return autoUpdate(anchorElement, floatingElement, () =>
        this._updatePosition(anchorElement, floatingElement),
      );
    });

    $effect(() => {
      if (!this.isShown || !this.isLayer) {
        return;
      }
      const onPointerDown = (event: PointerEvent) => {
        this._pointerDownOutside = this._isOutside(event.target);
      };
      const onPointerUp = (event: PointerEvent) => {
        if (this._pointerDownOutside && this._isOutside(event.target)) {
          this.requestOpenChange(false, 'outside click');
        }
        this._pointerDownOutside = false;
      };
      document.addEventListener('pointerdown', onPointerDown, true);
      document.addEventListener('pointerup', onPointerUp, true);
      return () => {
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('pointerup', onPointerUp, true);
      };
    });
  }

  get options() {
    return this._getOptions();
  }

  get label() {
    return this.options.label ?? this.options.id;
  }

  get isLayer() {
    return this.options.isLayer ?? true;
  }

  get isControlled() {
    return this.options.open !== undefined;
  }

  get open() {
    return this.options.open ?? this._internalOpen;
  }

  get isShown(): boolean {
    return this.open && (this.parent ? this.parent.isShown : true);
  }

  get triggerElement() {
    return this._triggerElement;
  }

  get floatingElement() {
    return this._floatingElement;
  }

  get triggerId() {
    return `${this.options.id}-trigger`;
  }

  get floatingId() {
    return `${this.options.id}-floating`;
  }

  get side() {
    return this._position.placement.split('-')[0];
  }

  show = () => this.requestOpenChange(true, 'show()');
  hide = () => this.requestOpenChange(false, 'hide()');
  toggle = () => this.requestOpenChange(!this.open, 'toggle()');

  requestOpenChange(nextOpen: boolean, reason: string) {
    if (nextOpen === this.open) {
      return;
    }
    if (nextOpen) {
      this.parent = this._findParentLayer();
    }
    this.options.onOpenChange?.(nextOpen);
    if (!this.isControlled) {
      this._internalOpen = nextOpen;
    }
    logEvent({
      label: this.label,
      requested: nextOpen,
      reason,
      outcome: this.open === nextOpen ? 'applied' : 'refused (controlled)',
    });
  }

  getTriggerProps<const CallerProps extends object = {}>(
    callerProps?: CallerProps,
  ) {
    const primitiveProps: AnyProps = {
      id: this.triggerId,
      'aria-controls': this.isLayer ? this.floatingId : undefined,
      'aria-expanded': this.isLayer ? this.open : undefined,
      'data-open': this.open ? '' : undefined,
      [this._triggerAttachmentKey]: this._attachTrigger,
    };
    if (this.isLayer) {
      primitiveProps.onclick = () => {
        if (this.options.toggleOnTriggerClick ?? true) {
          this.requestOpenChange(!this.open, 'trigger click');
        }
      };
      primitiveProps.onkeydown = this._handleEscape;
      primitiveProps.onfocusout = this._handleFocusOut;
    }
    return mergeProps(
      primitiveProps,
      (callerProps ?? {}) as AnyProps,
    ) as CallerProps & LooseProps;
  }

  getAnchorProps<const CallerProps extends object = {}>(
    callerProps?: CallerProps,
  ) {
    return mergeProps(
      {
        [this._anchorAttachmentKey]: this._attachAnchor,
      },
      (callerProps ?? {}) as AnyProps,
    ) as CallerProps & LooseProps;
  }

  getFloatingProps<const CallerProps extends object = {}>(
    callerProps?: CallerProps,
  ) {
    const { x, y, hidden, availableWidth, availableHeight, anchorWidth } =
      this._position;
    const primitiveProps: AnyProps = {
      id: this.floatingId,
      popover: 'manual',
      tabindex: this.isLayer ? -1 : undefined,
      'data-open': this.open ? '' : undefined,
      'data-side': this.side,
      'data-placement': this._position.placement,
      style: [
        'position:fixed',
        'inset:auto',
        'margin:0',
        `top:${y}px`,
        `left:${x}px`,
        `--available-width:${availableWidth}px`,
        `--available-height:${availableHeight}px`,
        `--anchor-width:${anchorWidth}px`,
        hidden ? 'visibility:hidden' : '',
      ]
        .filter(Boolean)
        .join(';'),
      [this._floatingAttachmentKey]: this._attachFloating,
    };
    if (this.isLayer) {
      primitiveProps.onkeydown = this._handleEscape;
      primitiveProps.onfocusout = this._handleFocusOut;
    }
    return mergeProps(
      primitiveProps,
      (callerProps ?? {}) as AnyProps,
    ) as CallerProps & LooseProps;
  }

  private _attachTrigger = (element: HTMLElement) => {
    this._triggerElement = element;
    return () => {
      this._triggerElement = null;
    };
  };

  private _attachAnchor = (element: HTMLElement) => {
    this._anchorElement = element;
    return () => {
      this._anchorElement = null;
    };
  };

  private _attachFloating = (element: HTMLElement) => {
    this._floatingElement = element;
    return () => {
      this._floatingElement = null;
    };
  };

  private _handleEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || !this.isShown) {
      return;
    }
    event.preventDefault();
    this.requestOpenChange(false, 'Escape');
  };

  private _handleFocusOut = (event: FocusEvent) => {
    if (!this.isShown) {
      return;
    }
    const next = event.relatedTarget as Node | null;
    if (next && !this._isOutside(next)) {
      return;
    }
    this.requestOpenChange(false, 'focus left');
  };

  private _isOutside(target: EventTarget | null) {
    if (!(target instanceof Node)) {
      return true;
    }
    return (
      !this._triggerElement?.contains(target) &&
      !this._floatingElement?.contains(target)
    );
  }

  private _findParentLayer() {
    const trigger = this._triggerElement;
    if (!trigger) {
      return null;
    }
    for (let i = openLayerOrder.length - 1; i >= 0; i--) {
      const candidate = openLayerOrder[i];
      if (candidate !== this && candidate.floatingElement?.contains(trigger)) {
        return candidate;
      }
    }
    return null;
  }

  private async _updatePosition(
    anchorElement: HTMLElement,
    floatingElement: HTMLElement,
  ) {
    let availableWidth = 0;
    let availableHeight = 0;
    const result = await computePosition(anchorElement, floatingElement, {
      strategy: 'fixed',
      placement: this.options.placement ?? 'bottom-start',
      middleware: [
        offset(this.options.offsetPx ?? 4),
        flip(),
        shift({ padding: 8 }),
        size({
          padding: 8,
          apply: (state) => {
            availableWidth = state.availableWidth;
            availableHeight = state.availableHeight;
          },
        }),
        hide(),
      ],
    });
    this._position = {
      x: result.x,
      y: result.y,
      placement: result.placement,
      hidden: result.middlewareData.hide?.referenceHidden ?? false,
      availableWidth,
      availableHeight,
      anchorWidth: anchorElement.getBoundingClientRect().width,
    };
  }
}
