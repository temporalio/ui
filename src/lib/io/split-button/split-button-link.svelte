<script lang="ts">
  import { ButtonLink, type ButtonLinkProps } from '../button';
  import { getSplitButtonContext } from './context';

  type SplitButtonLinkProps = Omit<ButtonLinkProps, 'colorScheme' | 'size'>;

  const props: SplitButtonLinkProps = $props();

  const splitButtonContext = getSplitButtonContext();
</script>

<ButtonLink
  {...props}
  colorScheme={splitButtonContext.colorScheme}
  size={splitButtonContext.size}
/>
