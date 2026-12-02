<!-- PROTOTYPE (throwaway, do not merge) -->
<script lang="ts">
  import { Button } from '$lib/io/button';
  import { IconChevronSelectorVertical } from '$lib/io/icon';

  import { getStyling } from './context';

  import { PopoverState } from './popover-state.svelte';

  type Props = {
    label: string;
    options: string[];
    value?: string;
  };

  let { label, options, value = $bindable(options[0]) }: Props = $props();

  const id = $props.id();
  const styling = getStyling();
  const select = new PopoverState(() => ({
    id,
    label: `select "${label}"`,
    placement: 'bottom-start',
  }));

  let activeIndex = $state(0);
  const optionId = (index: number) => `${id}-option-${index}`;

  $effect(() => {
    if (select.open) {
      activeIndex = Math.max(0, options.indexOf(value ?? ''));
    }
  });

  const choose = (index: number) => {
    value = options[index];
    select.hide();
  };

  const onTriggerKeydown = (event: KeyboardEvent) => {
    if (!select.open) {
      if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
        event.preventDefault();
        select.show();
      }
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      activeIndex = Math.min(options.length - 1, activeIndex + 1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      activeIndex = Math.max(0, activeIndex - 1);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(activeIndex);
    }
  };
</script>

<div class="flex flex-col gap-1">
  <span id="{id}-label" class="text-sm font-medium">{label}</span>
  <Button
    {...select.getTriggerProps({
      role: 'combobox',
      'aria-haspopup': 'listbox' as const,
      'aria-labelledby': `${id}-label`,
      'aria-activedescendant': select.open ? optionId(activeIndex) : undefined,
      onkeydown: onTriggerKeydown,
    })}
    colorScheme="tertiary"
    size="sm"
    TrailingIcon={IconChevronSelectorVertical}
    class="justify-between"
  >
    {value}
  </Button>
</div>
<div
  {...select.getFloatingProps({
    role: 'listbox',
    'aria-labelledby': `${id}-label`,
    class: styling().classes.listbox,
    onpointerdown: (event: PointerEvent) => event.preventDefault(),
    onmousedown: (event: MouseEvent) => event.preventDefault(),
  })}
>
  {#each options as option, index (option)}
    <div
      id={optionId(index)}
      role="option"
      aria-selected={option === value}
      data-active={index === activeIndex ? '' : undefined}
      class={styling().classes.option}
      onpointerenter={() => (activeIndex = index)}
      onclick={() => choose(index)}
      tabindex="-1"
      onkeydown={() => {}}
    >
      {option}
    </div>
  {/each}
</div>
