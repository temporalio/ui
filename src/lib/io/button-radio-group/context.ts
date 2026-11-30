import { createContext } from 'svelte';

import type { ButtonColorScheme, ButtonSize } from '../button';

export type ButtonRadioGroupColorScheme = Extract<
  ButtonColorScheme,
  'secondary' | 'tertiary'
>;

export type ButtonRadioGroupContext = {
  readonly name: string;
  readonly colorScheme: ButtonRadioGroupColorScheme;
  readonly size: ButtonSize;
  readonly disabled: boolean;
  value: string | undefined;
};

export const [getButtonRadioGroupContext, setButtonRadioGroupContext] =
  createContext<ButtonRadioGroupContext>();
