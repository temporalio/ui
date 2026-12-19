<script lang="ts">
  import { Button, type ButtonProps } from '../button';
  import { getSplitButtonContext } from './context';

  type SplitButtonButtonProps = Omit<ButtonProps, 'colorScheme' | 'size'>;

  const props: SplitButtonButtonProps = $props();

  const splitButtonContext = getSplitButtonContext();
</script>

<Button
  {...props}
  colorScheme={splitButtonContext.colorScheme}
  size={splitButtonContext.size}
/>
