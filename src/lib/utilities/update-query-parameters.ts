import { BROWSER } from 'esm-env';

import { goto as navigateTo } from '$app/navigation';
import type { ReadonlyURL } from '$app/state';

type UpdateQueryParams = {
  parameter: string;
  value?: string | number | boolean;
  url: ReadonlyURL;
  goto?: typeof navigateTo;
  allowEmpty?: boolean;
  clearParameters?: string[];
  options?: typeof gotoOptions;
};

export const gotoOptions = {
  reset: false,
  replace: false,
};

export const updateQueryParameters = async ({
  parameter,
  value,
  url,
  goto = navigateTo,
  allowEmpty = false,
  clearParameters = [],
  options = gotoOptions,
}: UpdateQueryParams): Promise<typeof value> => {
  const next = String(value);
  const params: Record<string, string> = {};
  let replaced = false;

  url.searchParams.forEach((value, key) => {
    if (key !== parameter) {
      params[key] = value;
    } else {
      if (next) {
        params[key] = next;
        replaced = true;
      } else if (allowEmpty) {
        params[key] = '';
        replaced = true;
      }
    }
  });
  const newQuery = new URLSearchParams(params);

  if (value && !replaced) {
    newQuery.set(parameter, next);
  } else if (allowEmpty && !replaced) {
    newQuery.set(parameter, '');
  }

  if (clearParameters.length) {
    clearParameters.forEach((parameter) => {
      newQuery.delete(parameter);
    });
  }

  if (BROWSER) {
    const query = newQuery?.toString();
    const newUrl = query ? `${url.pathname}?${query}` : url.pathname;

    goto(newUrl, options);
  }

  return value;
};

export type QueryParameter = {
  parameter: string;
  value?: string | number | boolean;
  allowEmpty?: boolean;
};

type UpdateMultipleQueryParams = {
  parameters: QueryParameter[];
  url: ReadonlyURL;
  goto?: typeof navigateTo;
  clearParameters?: string[];
};

export const updateMultipleQueryParameters = async ({
  parameters,
  url,
  goto = navigateTo,
  clearParameters = [],
}: UpdateMultipleQueryParams) => {
  const params: { [key: string]: string } = {};
  url.searchParams.forEach((value, key) => {
    if (!parameters.find(({ parameter }) => parameter === key)) {
      params[key] = value;
    }
  });
  const newQuery = new URLSearchParams(params);

  parameters.forEach(({ parameter, value, allowEmpty }) => {
    if (value || value === false) {
      newQuery.set(parameter, String(value));
    } else if (allowEmpty) {
      newQuery.set(parameter, '');
    }
  });

  if (clearParameters.length) {
    clearParameters.forEach((parameter) => {
      newQuery.delete(parameter);
    });
  }

  if (BROWSER) {
    const query = newQuery?.toString();
    const newUrl = query ? `${url.pathname}?${query}` : url.pathname;

    goto(newUrl, gotoOptions);
  }
};
