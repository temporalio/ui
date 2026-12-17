import { toStore } from 'svelte/store';

import { page as pageState } from '$app/state';

export const page = toStore(() => ({
  url: pageState.url,
  params: pageState.params,
  route: pageState.route,
  status: pageState.status,
  error: pageState.error,
  data: pageState.data,
  state: pageState.state,
  form: pageState.form,
}));
