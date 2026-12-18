import { msNumberToTs } from '@temporalio/common';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';

import type { ComputeStatus } from '$lib/types/deployments';

import {
  closeDeploymentClientTestRunner,
  getDeploymentClientTestRunner,
  VITE_SERVER_BOOT_TIMEOUT_MS,
} from './deployment-client-test-runner';

const computeStatuses: Record<string, ComputeStatus> = {
  Pending: { providerValidation: {} },
  Connected: {
    providerValidation: { lastCheckTime: msNumberToTs(1_000) },
  },
  Failed: {
    providerValidation: {
      lastCheckTime: msNumberToTs(1_000),
      errorMessage: 'Connection failed',
    },
  },
};

describe('deployment list connection status visibility', () => {
  let client: Awaited<ReturnType<typeof getDeploymentClientTestRunner>>;

  beforeAll(async () => {
    client = await getDeploymentClientTestRunner();
  }, VITE_SERVER_BOOT_TIMEOUT_MS);

  afterEach(async () => {
    await client.cleanup();
  });

  afterAll(closeDeploymentClientTestRunner);

  test('shows every connection status alongside the provider by default', async () => {
    const visible = client.renderRows({ computeStatuses });

    expect(visible.textContent?.match(/Lambda/g)).toHaveLength(3);
    for (const status of Object.keys(computeStatuses)) {
      expect(visible.textContent).toContain(status);
    }
  });

  test('keeps providers visible while hiding statuses when the consumer opts out', async () => {
    const hidden = client.renderRows({
      computeStatuses,
      showConnectionStatus: false,
    });

    expect(hidden.textContent?.match(/Lambda/g)).toHaveLength(3);
    for (const status of Object.keys(computeStatuses)) {
      expect(hidden.textContent).not.toContain(status);
    }
  });
});
