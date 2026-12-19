import { derived, get, writable } from 'svelte/store';

import { resolve } from '$app/paths';

import { persistStore } from '$lib/stores/persist-store';
import type { Settings, User } from '$lib/types/global';
import { getApiOrigin } from '$lib/utilities/get-api-origin';

export const authUser = persistStore<User>('AuthUser', {});

type CurrentUser = {
  displayName: string;
  picture?: string;
  profile?: string;
  canLogOut: boolean;
};

type Session = Pick<Settings['auth'], 'enabled' | 'sessionManagement' | 'user'>;

const session = writable<Session>({ enabled: true });

const displayName = (user: User) =>
  user?.email?.trim() || user?.name?.trim() || '';

export const authUserDisplayName = derived(authUser, displayName);

export const usesLocalSession = (auth = get(session)) =>
  auth.enabled && auth.sessionManagement !== 'external';

export const resolveCurrentUser = (
  auth: Session,
  user: User,
): CurrentUser | null => {
  if (!auth.enabled) return null;
  if (!usesLocalSession(auth)) {
    return auth.user
      ? { displayName: auth.user.displayName, canLogOut: false }
      : null;
  }
  if (!user?.accessToken) return null;
  return {
    displayName: displayName(user),
    picture: user.picture,
    profile: user.profile,
    canLogOut: true,
  };
};

export const currentUser = derived(
  [session, authUser],
  ([$session, $authUser]) => resolveCurrentUser($session, $authUser),
);

export const getAuthUser = (): User =>
  usesLocalSession() ? get(authUser) : {};

export const setAuthUser = (user: User) => {
  const { accessToken, idToken, name, email, picture } = user;

  if (!accessToken) {
    throw new Error('No access token');
  }

  authUser.set({
    accessToken,
    idToken,
    name,
    email,
    picture,
  });
};

export const clearAuthUser = () => {
  authUser.set({});
};

export const initializeAuthSession = (auth: Session) => {
  session.set(auth);
  if (!usesLocalSession(auth)) clearAuthUser();
};

/**
 * Logs out the user by calling the backend logout endpoint
 * and clearing local auth state.
 */
export async function logout(): Promise<void> {
  try {
    const logoutUrl = new URL(
      resolve('/auth/logout', {}),
      getApiOrigin() ?? window.location.origin,
    ).toString();

    await fetch(logoutUrl, {
      method: 'GET',
      credentials: 'include',
      redirect: 'manual',
    });

    console.info('[Auth] Logout successful, cookies cleared');
  } catch (error) {
    console.error('[Auth] Logout request failed:', error);
  }

  clearAuthUser();
  window.location.assign(resolve('/', {}));
}
