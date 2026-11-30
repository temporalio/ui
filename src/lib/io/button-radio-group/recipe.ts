import { twJoin, twMerge } from 'tailwind-merge';

import type { ButtonRadioGroupColorScheme } from './context';
import { buttonRecipe, type ButtonSize } from '../button';
import { type GroupRoundness, roundnessGroupRecipe } from '../roundness-group';

const fieldsetResetClasses = twJoin('m-0', 'min-w-0', 'border-0', 'p-0');

export const buttonRadioGroupRecipe = ({
  roundness,
  className,
}: {
  roundness: GroupRoundness;
  className?: string;
}) =>
  twMerge(
    roundnessGroupRecipe({ roundness, innerBorderHandling: 'collapse' }),
    fieldsetResetClasses,
    'inline-flex',
    className,
  );

type BackgroundState = 'unchecked' | 'checked';

const staticBackgroundClasses: Record<
  ButtonRadioGroupColorScheme,
  Record<BackgroundState, string>
> = {
  secondary: {
    unchecked: twJoin(
      'bg-interactive-secondary',
      '[&:not(:disabled)]:hover:bg-interactive-secondary',
      '[&:not(:disabled)]:active:bg-interactive-secondary',
    ),
    checked: twJoin(
      'bg-interactive-secondary-press',
      '[&:not(:disabled)]:hover:bg-interactive-secondary-press',
      '[&:not(:disabled)]:active:bg-interactive-secondary-press',
    ),
  },
  tertiary: {
    unchecked: twJoin(
      'bg-interactive-tertiary',
      '[&:not(:disabled)]:hover:bg-interactive-tertiary',
      '[&:not(:disabled)]:active:bg-interactive-tertiary',
    ),
    checked: twJoin(
      'bg-interactive-tertiary-press',
      '[&:not(:disabled)]:hover:bg-interactive-tertiary-press',
      '[&:not(:disabled)]:active:bg-interactive-tertiary-press',
    ),
  },
};

const focusClasses = twJoin(
  'has-[:focus-visible]:z-10',
  'has-[:focus-visible]:outline',
  'has-[:focus-visible]:outline-2',
  'has-[:focus-visible]:outline-offset-2',
  'has-[:focus-visible]:outline-interactive-primary',
);

const iconOnlyClasses = twJoin('aspect-square', 'p-0');

export type ButtonRadioDisabledScope = 'group' | 'option';

const disabledClasses: Record<ButtonRadioDisabledScope, string> = {
  group: twJoin('cursor-not-allowed', 'opacity-disabled'),
  option: twJoin('cursor-not-allowed', '[&>:not(input)]:opacity-disabled'),
};

export const buttonRadioRecipe = ({
  colorScheme,
  size,
  checked,
  disabledScope,
  iconOnly,
  className,
}: {
  colorScheme: ButtonRadioGroupColorScheme;
  size: ButtonSize;
  checked: boolean;
  disabledScope?: ButtonRadioDisabledScope;
  iconOnly: boolean;
  className?: string;
}) => {
  const ignoresHoverAndPress = checked || !!disabledScope;

  return twMerge(
    buttonRecipe({ colorScheme, size }),
    ignoresHoverAndPress &&
      staticBackgroundClasses[colorScheme][checked ? 'checked' : 'unchecked'],
    focusClasses,
    iconOnly && iconOnlyClasses,
    disabledScope && disabledClasses[disabledScope],
    className,
  );
};
