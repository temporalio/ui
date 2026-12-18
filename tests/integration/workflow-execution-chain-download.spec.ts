import { readFile } from 'node:fs/promises';

import { expect, type Page, test } from '@playwright/test';
import { unzipSync } from 'fflate';

import { EVENT_HISTORY_API } from '~/test-utilities/mocks/event-history';
import {
  chainUrl,
  deferred,
  linearChain,
  mockChain,
  type MockRun,
  workflowId,
} from '~/test-utilities/mocks/workflow-execution-chain';

const card = (page: Page, runId: string) =>
  page
    .getByRole('group', { name: /^Runs, \d+ loaded$/ })
    .getByRole('button', { name: new RegExp(`^Run ${runId}, `) });

const timeline = (page: Page) => page.locator('#event-history-timeline-graph');

const downloadModal = (page: Page) => page.locator('#download-history');

const selectWholeChain = async (page: Page) => {
  await card(page, 'run-01').click({ modifiers: ['Shift'] });
  await expect(
    timeline(page).getByRole('button', { name: /^Event Work1:/ }),
  ).toBeVisible();
};

const openDownloadModal = async (page: Page) => {
  await page.getByTestId('download').click();
  await expect(downloadModal(page)).toBeVisible();
};

const confirmDownload = (page: Page) =>
  downloadModal(page).getByRole('button', { name: 'Download' }).click();

const holdDownloadOf = async (page: Page, runId: string) => {
  const gate = deferred();
  await page.route(EVENT_HISTORY_API, async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('execution.runId') !== runId) {
      return route.fallback();
    }
    await gate.promise;
    return route.fallback();
  });
  return gate;
};

const mockThreeRunChain = (page: Page, runs: MockRun[] = linearChain(3)) =>
  mockChain(page, { runs, current: () => 'run-03' });

test.describe('Workflow execution chain download', () => {
  test('downloads events.json for a range of one', async ({ page }) => {
    await mockThreeRunChain(page);
    await page.goto(chainUrl('run-01'));
    await expect(
      timeline(page).getByRole('button', { name: /^Event Work3:/ }),
    ).toBeVisible();

    await openDownloadModal(page);
    await expect(page.getByTestId('view-raw-event-history')).toBeVisible();
    await expect(page.getByTestId('view-raw-event-history')).toHaveAttribute(
      'href',
      `/namespaces/default/workflows/${workflowId}/run-03/history.json`,
    );
    const download = page.waitForEvent('download');
    await confirmDownload(page);

    expect((await download).suggestedFilename()).toMatch(
      /run-03.*events\.json$/,
    );
    await expect(downloadModal(page)).toBeHidden();
  });

  test('downloads a range as one zip with progress', async ({ page }) => {
    await mockThreeRunChain(page);
    await page.goto(chainUrl('run-01'));
    await selectWholeChain(page);

    await openDownloadModal(page);
    await expect(downloadModal(page)).toContainText(
      'Downloads 3 runs as one .zip file',
    );
    await expect(page.getByTestId('view-raw-event-history')).toHaveCount(0);

    const gate = await holdDownloadOf(page, 'run-02');
    const download = page.waitForEvent('download');
    await confirmDownload(page);

    await expect(downloadModal(page).getByRole('status')).toHaveText(
      'Downloading run 2 of 3',
    );
    gate.resolve();

    const zip = await download;
    expect(zip.suggestedFilename()).toBe('chain-workflow.zip');
    const files = unzipSync(new Uint8Array(await readFile(await zip.path())));
    expect(Object.keys(files)).toEqual([
      '01-run-01.json',
      '02-run-02.json',
      '03-run-03.json',
    ]);
    await expect(downloadModal(page)).toBeHidden();
  });

  test('shows an error and downloads nothing when a Run fails', async ({
    page,
  }) => {
    const runs = linearChain(3).map((run) =>
      run.runId === 'run-02' ? { ...run, historyErrorStatus: 503 } : run,
    );
    await mockThreeRunChain(page, runs);
    await page.goto(chainUrl('run-01'));
    await selectWholeChain(page);

    await openDownloadModal(page);
    let downloaded = false;
    page.on('download', () => {
      downloaded = true;
    });
    await confirmDownload(page);

    await expect(downloadModal(page).getByRole('alert')).toHaveText(
      'Could not download run run-02. Nothing was downloaded.',
    );
    await expect(downloadModal(page)).toBeVisible();
    expect(downloaded).toBe(false);
  });
});
