import { resolve } from '$app/paths';

export const resolvePath = resolve as (
  route: string,
  params?: Record<string, string>,
) => string;

export const basePath = (): string => resolvePath('/').slice(0, -1);
