import type { GetClusterInfoResponse } from '$lib/types';
import type { Settings } from '$lib/types/global';

import { meetsMinimumVersion } from './version-check';

export const UPGRADE_DISTRIBUTIONS = [
  'cli',
  'docker',
  'helm',
  'server',
] as const;

export type UpgradeDistribution = (typeof UPGRADE_DISTRIBUTIONS)[number];

export type VersionProduct = 'temporal-server' | 'temporal-ui' | 'temporal-cli';

export type NoticeSeverity = 'high' | 'low';

export type VersionNotice = {
  product: VersionProduct;
  current: string;
  recommended: string;
  severity: NoticeSeverity;
  message: string;
  href: string;
};

type NoticeSettings = Pick<
  Settings,
  'notifyOnNewVersion' | 'distribution' | 'distributionVersion'
>;

const PRODUCT_LABELS: Record<VersionProduct, string> = {
  'temporal-server': 'server',
  'temporal-ui': 'ui',
  'temporal-cli': 'cli',
};

const HIGH_SEVERITIES = new Set(['SEVERITY_HIGH', 'High']);

export const toUpgradeDistribution = (value?: string): UpgradeDistribution =>
  UPGRADE_DISTRIBUTIONS.find((distribution) => distribution === value) ??
  'server';

export const productLabel = (product: VersionProduct): string =>
  PRODUCT_LABELS[product];

export const isHighSeverity = (severity: unknown): boolean =>
  HIGH_SEVERITIES.has(String(severity));

export const noticeHref = (
  product: VersionProduct,
  distribution: UpgradeDistribution,
  recommended: string,
): string => {
  if (product === 'temporal-cli') {
    return `https://github.com/temporalio/cli/releases/tag/v${recommended}`;
  }
  if (
    product === 'temporal-ui' &&
    (distribution === 'docker' || distribution === 'helm')
  ) {
    return `https://hub.docker.com/r/temporalio/ui/tags?name=${recommended}`;
  }
  const repo = product === 'temporal-ui' ? 'ui' : 'temporal';
  return `https://github.com/temporalio/${repo}/releases/tag/v${recommended}`;
};

export const upgradeNoticeKey = ({
  product,
  recommended,
}: Pick<VersionNotice, 'product' | 'recommended'>): string =>
  `${product}@${recommended}`;

export const getServerNotice = (
  cluster: GetClusterInfoResponse | undefined,
  settings: NoticeSettings | undefined,
): VersionNotice | null => {
  if (!settings?.notifyOnNewVersion) return null;

  const distribution = toUpgradeDistribution(settings.distribution);
  if (distribution === 'cli') return null;

  const versionInfo = cluster?.versionInfo;
  const current = versionInfo?.current?.version;
  const recommended = versionInfo?.recommended?.version;
  if (!current || !recommended || current !== cluster?.serverVersion) {
    return null;
  }
  if (meetsMinimumVersion(recommended, current)) return null;

  const alerts = versionInfo?.alerts ?? [];
  if (!alerts.length) return null;

  const highAlert = alerts.find((alert) => isHighSeverity(alert.severity));

  return {
    product: 'temporal-server',
    current,
    recommended,
    severity: highAlert ? 'high' : 'low',
    message: (highAlert ?? alerts[0]).message ?? '',
    href: noticeHref('temporal-server', distribution, recommended),
  };
};
