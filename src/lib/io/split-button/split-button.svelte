<script lang="ts" module>
  import type { SplitButtonColorScheme } from './context';

  const joinClasses: Record<SplitButtonColorScheme, string> = {
    primary: '[&>*:not(:first-child)]:ml-px',
    secondary: '[&>*:not(:first-child)]:border-l-0',
    tertiary: '[&>*:not(:first-child)]:border-l-0',
  };
</script>

<script lang="ts">
  import { twMerge } from 'tailwind-merge';

  import { RoundnessGroup, type RoundnessGroupProps } from '../roundness-group';
  import { setSplitButtonContext, type SplitButtonContext } from './context';

  interface SplitButtonProps
    extends
      Partial<Omit<RoundnessGroupProps, 'innerBorderHandling'>>,
      SplitButtonContext {}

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
