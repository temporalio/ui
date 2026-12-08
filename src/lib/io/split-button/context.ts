import { createContext } from 'svelte';

import type { ButtonColorScheme, ButtonSize } from '../button';

export type SplitButtonColorScheme = Extract<
  ButtonColorScheme,
  'primary' | 'secondary' | 'tertiary'
>;

export type SplitButtonContext = {
  readonly colorScheme?: SplitButtonColorScheme;
  readonly size?: ButtonSize;
};

export const [getSplitButtonContext, setSplitButtonContext] =
  createContext<SplitButtonContext>();
