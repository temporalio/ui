// PROTOTYPE (throwaway, do not merge)
import { getContext, setContext } from 'svelte';

import type { StylingVariant } from './recipes';

const STYLING_KEY = Symbol('prototype-popover-styling');

export function setStyling(getStyling: () => StylingVariant) {
  setContext(STYLING_KEY, getStyling);
}

export function getStyling(): () => StylingVariant {
  return getContext(STYLING_KEY);
}
