<!-- PROTOTYPE (throwaway, do not merge) -->
<script lang="ts">
  import { type Snippet, tick } from 'svelte';

  import { Button } from '$lib/io/button';
  import { IconFilter } from '$lib/io/icon';

  import { getStyling } from './context';

  import { PopoverState } from './popover-state.svelte';

  type Props = {
    label: string;
    open?: boolean;
    refuseClose?: boolean;
    children: Snippet<[{ close: () => void }]>;
  };

  let {
    label,
    open = $bindable(false),
    refuseClose = false,
    children,
  }: Props = $props();

  const id = $props.id();
  const styling = getStyling();
  const panel = new PopoverState(() => ({
    id,
    label: `panel "${label}"${refuseClose ? ' (controlled, refusing close)' : ''}`,
    open,
    onOpenChange: (nextOpen) => {
      if (!nextOpen && refuseClose) {
        return;
      }
      open = nextOpen;
    },
  }));

  $effect(() => {
    if (!panel.isShown) {
      return;
    }
    tick().then(() => {
      const first = panel.floatingElement?.querySelector<HTMLElement>(
        'button, input, select, textarea, [tabindex="0"]',
      );
      (first ?? panel.floatingElement)?.focus();
    });
  });
</script>

<Button
  {...panel.getTriggerProps({ 'aria-haspopup': 'dialog' as const })}
  colorScheme="secondary"
  size="sm"
  LeadingIcon={IconFilter}
>
  {label}
</Button>
<div
  {...panel.getFloatingProps({
    role: 'dialog',
    'aria-labelledby': panel.triggerId,
    class: styling().classes.panel,
  })}
>
  {@render children({ close: panel.hide })}
</div>
