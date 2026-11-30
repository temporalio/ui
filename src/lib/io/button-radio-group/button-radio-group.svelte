<script lang="ts" module>
  import type { HTMLFieldsetAttributes } from 'svelte/elements';

  import type { ButtonSize } from '../button';
  import type { GroupRoundness } from '../roundness-group';
  import type { ButtonRadioGroupColorScheme } from './context';

  export interface ButtonRadioGroupProps extends Omit<
    HTMLFieldsetAttributes,
    'class' | 'name' | 'disabled'
  > {
    name?: string;
    value?: string;
    colorScheme?: ButtonRadioGroupColorScheme;
    size?: ButtonSize;
    disabled?: boolean;
    roundness?: GroupRoundness;
    class?: string;
  }
</script>

<script lang="ts">
  import { setButtonRadioGroupContext } from './context';
  import { buttonRadioGroupRecipe } from './recipe';

  let {
    name,
    value = $bindable(),
    colorScheme = 'secondary',
    size = 'md',
    disabled = false,
    roundness = 'base',
    class: className,
    children,
    ...rest
  }: ButtonRadioGroupProps = $props();

  const generatedName = $props.id();

  setButtonRadioGroupContext({
    get name() {
      return name ?? generatedName;
    },
    get colorScheme() {
      return colorScheme;
    },
    get size() {
      return size;
    },
    get disabled() {
      return disabled;
    },
    get value() {
      return value;
    },
    set value(nextValue) {
      value = nextValue;
    },
  });
</script>

<fieldset
  role="radiogroup"
  {...rest}
  {disabled}
  class={buttonRadioGroupRecipe({ roundness, className })}
>
  {@render children?.()}
</fieldset>
