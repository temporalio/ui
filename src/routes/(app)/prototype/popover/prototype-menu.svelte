<!-- PROTOTYPE (throwaway, do not merge) -->
<script lang="ts">
  import { Button } from '$lib/io/button';
  import { IconEllipsisVertical } from '$lib/io/icon';

  import { getStyling } from './context';

  import { PopoverState } from './popover-state.svelte';
  import { TooltipState } from './tooltip-state.svelte';

  type MenuItem = { label: string; onSelect?: () => void };

  type Props = {
    label: string;
    tooltip?: string;
    items: MenuItem[];
  };

  let { label, tooltip: tooltipContent, items }: Props = $props();

  const id = $props.id();
  const styling = getStyling();
  const menu = new PopoverState(() => ({
    id,
    label: `menu "${label}"`,
    placement: 'bottom-end',
  }));
  const tooltip = new TooltipState(() => ({
    id: `${id}-tip`,
    label: `tooltip on menu "${label}"`,
  }));

  let itemElements = $state<HTMLElement[]>([]);
  let pendingFocus = $state<'first' | 'last' | null>(null);

  $effect(() => {
    if (!menu.isShown || !pendingFocus) {
      return;
    }
    const target =
      pendingFocus === 'first' ? itemElements[0] : itemElements.at(-1);
    target?.focus();
    pendingFocus = null;
  });

  const onTriggerKeydown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      pendingFocus = event.key === 'ArrowDown' ? 'first' : 'last';
      menu.show();
    }
  };

  const onTriggerClick = () => {
    if (!menu.open) {
      pendingFocus = 'first';
    }
  };

  const onMenuKeydown = (event: KeyboardEvent) => {
    const index = itemElements.indexOf(document.activeElement as HTMLElement);
    const last = itemElements.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: index >= last ? 0 : index + 1,
      ArrowUp: index <= 0 ? last : index - 1,
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      itemElements[moves[event.key]]?.focus();
    }
  };

  const select = (item: MenuItem) => {
    item.onSelect?.();
    menu.hide();
  };

  const triggerProps = $derived(
    menu.getTriggerProps(
      tooltipContent
        ? tooltip.getTriggerProps({
            'aria-haspopup': 'menu' as const,
            'aria-label': label,
            onkeydown: onTriggerKeydown,
            onclick: onTriggerClick,
          })
        : {
            'aria-haspopup': 'menu' as const,
            'aria-label': label,
            onkeydown: onTriggerKeydown,
            onclick: onTriggerClick,
          },
    ),
  );
</script>

<Button
  {...triggerProps}
  colorScheme="ghost"
  size="sm"
  LeadingIcon={IconEllipsisVertical}
/>
{#if tooltipContent}
  <div {...tooltip.getFloatingProps({ class: styling().classes.tooltip })}>
    {tooltipContent}
  </div>
{/if}
<div
  {...menu.getFloatingProps({
    role: 'menu',
    'aria-labelledby': menu.triggerId,
    class: styling().classes.menu,
    onkeydown: onMenuKeydown,
  })}
>
  {#each items as item, index (item.label)}
    <button
      type="button"
      role="menuitem"
      tabindex="-1"
      class={styling().classes.menuItem}
      bind:this={itemElements[index]}
      onclick={() => select(item)}
    >
      {item.label}
    </button>
  {/each}
</div>
