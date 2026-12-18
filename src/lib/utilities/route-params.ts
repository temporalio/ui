import { page } from '$app/state';
import type { LayoutParams } from '$app/types';

export type RouteParamName = keyof LayoutParams<'/'>;

export const requiredParam = (name: RouteParamName): string => {
  const value = page.params[name];
  if (value === undefined) {
    throw new Error(
      `Route parameter "${name}" is not available on ${page.url.pathname}`,
    );
  }
  return value;
};
