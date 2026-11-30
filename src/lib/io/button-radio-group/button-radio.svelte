<script lang="ts" module>
  import type { HTMLInputAttributes } from 'svelte/elements';

  import type { IconComponent } from '$lib/io/icon';
  import type { ConditionalValue } from '$lib/io/types';

  export interface ButtonRadioProps extends Omit<
    HTMLInputAttributes,
    'type' | 'name' | 'value' | 'checked' | 'class' | 'size'
  > {
    value: string;
    Icon?: ConditionalValue<IconComponent>;
    class?: string;
  }
</script>

<script lang="ts">
  import { getButtonRadioGroupContext } from './context';
  import { type ButtonRadioDisabledScope, buttonRadioRecipe } from './recipe';

  let {
    value,
    Icon,
    disabled: optionDisabled = false,
    class: className,
    children,
    onchange,
    ...rest
  }: ButtonRadioProps = $props();

  const buttonRadioGroup = getButtonRadioGroupContext();

  const checked = $derived(buttonRadioGroup.value === value);
  const disabledScope = $derived.by(
    (): ButtonRadioDisabledScope | undefined => {
      if (buttonRadioGroup.disabled) {
        return 'group';
      }
      if (optionDisabled) {
        return 'option';
      }
      return undefined;
    },
  );
  const iconSize = $derived(buttonRadioGroup.size === 'md' ? 16 : 12);
</script>

<label
  class={buttonRadioRecipe({
    colorScheme: buttonRadioGroup.colorScheme,
    size: buttonRadioGroup.size,
    checked,
    disabledScope,
    iconOnly: !!Icon && !children,
    className,
  })}
>
  <input
    {...rest}
    type="radio"
    class="sr-only"
    name={buttonRadioGroup.name}
    {value}
    {checked}
    disabled={optionDisabled}
    onchange={(event) => {
      buttonRadioGroup.value = value;
      onchange?.(event);
    }}
  />
  {#if Icon}
    <Icon width={iconSize} height={iconSize} />
  {/if}
  {#if children}
    <span>{@render children()}</span>
  {/if}
</label>
