import { describe, expect, it } from 'vitest';

import type { GetClusterInfoResponse } from '$lib/types';

import {
  getServerNotice,
  isHighSeverity,
  noticeHref,
  toUpgradeDistribution,
  upgradeNoticeKey,
} from './upgrade-notice';

type Alert = { message: string; severity: string };

const cluster = ({
  serverVersion = '1.29.1',
  current = '1.29.1',
  recommended = '1.30.2',
  alerts = [
    { message: 'A new release is available!', severity: 'SEVERITY_LOW' },
  ],
}: {
  serverVersion?: string;
  current?: string;
  recommended?: string | null;
  alerts?: Alert[];
} = {}) =>
  ({
    serverVersion,
    versionInfo: {
      current: { version: current },
      recommended: recommended === null ? null : { version: recommended },
      alerts,
    },
  }) as unknown as GetClusterInfoResponse;

const settings = (
  overrides: {
    notifyOnNewVersion?: boolean;
    distribution?: string;
    distributionVersion?: string;
  } = {},
) => ({ notifyOnNewVersion: true, distribution: 'docker', ...overrides });

describe('getServerNotice', () => {
  it('returns a low notice for a new server release', () => {
    expect(getServerNotice(cluster(), settings())).toEqual({
      product: 'temporal-server',
      current: '1.29.1',
      recommended: '1.30.2',
      severity: 'low',
      message: 'A new release is available!',
      href: 'https://github.com/temporalio/temporal/releases/tag/v1.30.2',
    });
  });

  it.each(['docker', 'helm', 'server', undefined])(
    'links to the server release for the %s distribution',
    (distribution) => {
      expect(getServerNotice(cluster(), settings({ distribution }))?.href).toBe(
        'https://github.com/temporalio/temporal/releases/tag/v1.30.2',
      );
    },
  );

  it('returns null with no alerts', () => {
    expect(getServerNotice(cluster({ alerts: [] }), settings())).toBeNull();
  });

  it('returns null when the version info is from before an upgrade', () => {
    expect(
      getServerNotice(cluster({ serverVersion: '1.30.2' }), settings()),
    ).toBeNull();
  });

  it('returns null with no version info', () => {
    expect(
      getServerNotice(
        { serverVersion: '1.29.1' } as GetClusterInfoResponse,
        settings(),
      ),
    ).toBeNull();
    expect(getServerNotice(undefined, settings())).toBeNull();
  });

  it('returns null when the server already runs the recommended version', () => {
    expect(
      getServerNotice(cluster({ recommended: '1.29.1' }), settings()),
    ).toBeNull();
  });

  it('returns null when the recommended version is older', () => {
    expect(
      getServerNotice(cluster({ recommended: '1.28.4' }), settings()),
    ).toBeNull();
  });

  it('returns null with no recommended version', () => {
    expect(
      getServerNotice(cluster({ recommended: null }), settings()),
    ).toBeNull();
  });

  it('returns null when notices are off', () => {
    expect(
      getServerNotice(cluster(), settings({ notifyOnNewVersion: false })),
    ).toBeNull();
    expect(getServerNotice(cluster(), undefined)).toBeNull();
  });

  it('returns null for a CLI install', () => {
    expect(
      getServerNotice(
        cluster(),
        settings({ distribution: 'cli', distributionVersion: '1.8.3' }),
      ),
    ).toBeNull();
  });

  it('marks a notice high and takes the first high message', () => {
    const notice = getServerNotice(
      cluster({
        recommended: '1.29.2',
        alerts: [
          { message: 'A new release is available!', severity: 'SEVERITY_LOW' },
          {
            message: 'Critical bug fixed in 1.29.2',
            severity: 'SEVERITY_HIGH',
          },
          { message: 'Another fix', severity: 'SEVERITY_HIGH' },
        ],
      }),
      settings(),
    );
    expect(notice?.severity).toBe('high');
    expect(notice?.message).toBe('Critical bug fixed in 1.29.2');
  });

  it('treats a medium alert as low', () => {
    const notice = getServerNotice(
      cluster({ alerts: [{ message: 'Fix', severity: 'SEVERITY_MEDIUM' }] }),
      settings(),
    );
    expect(notice?.severity).toBe('low');
  });
});

describe('isHighSeverity', () => {
  it.each([
    ['SEVERITY_HIGH', true],
    ['High', true],
    ['SEVERITY_MEDIUM', false],
    ['SEVERITY_LOW', false],
    [1, false],
    [undefined, false],
  ])('%s is high: %s', (severity, expected) => {
    expect(isHighSeverity(severity)).toBe(expected);
  });
});

describe('noticeHref', () => {
  it.each([
    [
      'temporal-server',
      'docker',
      'https://github.com/temporalio/temporal/releases/tag/v1.30.2',
    ],
    [
      'temporal-server',
      'helm',
      'https://github.com/temporalio/temporal/releases/tag/v1.30.2',
    ],
    [
      'temporal-server',
      'server',
      'https://github.com/temporalio/temporal/releases/tag/v1.30.2',
    ],
    [
      'temporal-ui',
      'server',
      'https://github.com/temporalio/ui/releases/tag/v1.30.2',
    ],
    [
      'temporal-ui',
      'docker',
      'https://hub.docker.com/r/temporalio/ui/tags?name=1.30.2',
    ],
    [
      'temporal-ui',
      'helm',
      'https://hub.docker.com/r/temporalio/ui/tags?name=1.30.2',
    ],
    [
      'temporal-cli',
      'cli',
      'https://github.com/temporalio/cli/releases/tag/v1.30.2',
    ],
  ] as const)('%s on %s links to %s', (product, distribution, href) => {
    expect(noticeHref(product, distribution, '1.30.2')).toBe(href);
  });
});

describe('upgradeNoticeKey', () => {
  it('changes when a newer version is recommended', () => {
    const first = upgradeNoticeKey({
      product: 'temporal-server',
      recommended: '1.30.2',
    });
    expect(first).toBe('temporal-server@1.30.2');
    expect(
      upgradeNoticeKey({ product: 'temporal-server', recommended: '1.30.3' }),
    ).not.toBe(first);
  });

  it('never matches a key from the earlier GitHub lookup', () => {
    const notice = getServerNotice(cluster(), settings());
    expect(notice && upgradeNoticeKey(notice)).not.toBe('docker@2.57.0');
    expect(notice && upgradeNoticeKey(notice)).not.toBe('docker@1.30.2');
  });
});

describe('toUpgradeDistribution', () => {
  it('falls back to server for an unknown distribution', () => {
    expect(toUpgradeDistribution('nix')).toBe('server');
    expect(toUpgradeDistribution(undefined)).toBe('server');
    expect(toUpgradeDistribution('helm')).toBe('helm');
  });
});
