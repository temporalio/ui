export const CLOUD_SERVER_VERSION = 'cloud';

export const meetsMinimumVersion = (
  minimumVersion: string | undefined,
  currentVersion: string | undefined,
): boolean => {
  if (!minimumVersion || !currentVersion) {
    return false;
  }

  const [major1, minor1, patch1] = minimumVersion.split('.').map(Number);
  const [major2, minor2, patch2] = currentVersion.split('.').map(Number);

  if (major1 !== major2) {
    return major2 > major1;
  }

  if (minor1 !== minor2) {
    return minor1 === undefined || minor2 > minor1;
  }

  return patch1 === undefined || patch2 >= patch1;
};

export const serverMeetsMinimumVersion = (
  minimumVersion: string,
  serverVersion: string | undefined,
): boolean =>
  serverVersion === CLOUD_SERVER_VERSION ||
  meetsMinimumVersion(minimumVersion, serverVersion);
