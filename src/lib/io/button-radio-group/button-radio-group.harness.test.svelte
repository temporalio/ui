<script lang="ts">
  import { IconCalendar } from '$lib/io/icon';

  import ButtonRadioGroup from './button-radio-group.svelte';
  import ButtonRadio from './button-radio.svelte';

  let {
    value = $bindable(),
    name,
    disabled,
    disabledOption,
  }: {
    value?: string;
    name?: string;
    disabled?: boolean;
    disabledOption?: string;
  } = $props();
</script>

<ButtonRadioGroup aria-label="View" {name} {disabled} bind:value>
  <ButtonRadio value="list" disabled={disabledOption === 'list'}
    >List</ButtonRadio
  >
  <ButtonRadio value="grid" disabled={disabledOption === 'grid'}
    >Grid</ButtonRadio
  >
  <ButtonRadio
    value="calendar"
    Icon={IconCalendar}
    aria-label="Calendar"
    disabled={disabledOption === 'calendar'}
  />
</ButtonRadioGroup>
