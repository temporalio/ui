import '../../app.css';

import { error, redirect } from '@sveltejs/kit';

import type { LayoutLoad } from './$types';

import { fetchSettings } from '$lib/services/settings-service';
import { initializeAuthSession, usesLocalSession } from '$lib/stores/auth-user';
import type { Settings } from '$lib/types/global';
import { routeForAuthentication } from '$lib/utilities/route-for';

export const ssr = false;

export const load: LayoutLoad = async function ({ fetch, url }) {
  const settings: Settings = await fetchSettings(fetch);

  initializeAuthSession(settings.auth);
  if (!usesLocalSession()) {
    error(404);
  }

  if (settings.auth.redirectToProvider && !url.searchParams.has('error')) {
    redirect(
      302,
      routeForAuthentication({
        settings,
        searchParams: url.searchParams,
        originUrl: url.origin,
      }),
    );
  }

  return {
    settings,
  };
};
