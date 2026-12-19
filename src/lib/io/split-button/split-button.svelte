<script lang="ts" module>
  import type { HTMLAttributes } from 'svelte/elements';

  import type { ButtonSize } from '../button';
  import type { GroupRoundness } from '../roundness-group';
  import type { SplitButtonColorScheme } from './context';

  export interface SplitButtonProps extends Omit<
    HTMLAttributes<HTMLSpanElement>,
    'class'
  > {
    colorScheme?: SplitButtonColorScheme;
    size?: ButtonSize;
    roundness?: GroupRoundness;
    class?: string;
  }

  const joinClasses: Record<SplitButtonColorScheme, string> = {
    primary: '[&>*:not(:first-child)]:ml-px',
    secondary: '[&>*:not(:first-child)]:border-l-0',
    tertiary: '[&>*:not(:first-child)]:border-l-0',
  };
</script>

<script lang="ts">
  import { twMerge } from 'tailwind-merge';

  import { RoundnessGroup } from '../roundness-group';
  import { setSplitButtonContext } from './context';

  const {
    colorScheme = 'primary',
    size,
    roundness = 'base',
    class: className,
    ...roundnessGroupProps
  }: SplitButtonProps = $props();

  setSplitButtonContext({
    get colorScheme() {
      return colorScheme;
    },
    get size() {
      return size;
    },
  });
</script>

<RoundnessGroup
  role="group"
  {...roundnessGroupProps}
  {roundness}
  class={twMerge(
    'inline-flex',
    '[&>*:focus-visible]:z-10',
    joinClasses[colorScheme],
    className,
  )}
/>
