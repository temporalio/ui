import { expect, type Page, test } from '@playwright/test';

import {
  makeWorkflowCompleted,
  makeWorkflowStarted,
} from '$src/lib/services/test-helpers/synthetic-events';
import {
  mockEventHistoryApi,
  mockWorkflowApis,
} from '~/test-utilities/mock-apis';
import { EVENT_HISTORY_API } from '~/test-utilities/mocks/event-history';
import { mockWorkflow } from '~/test-utilities/mocks/workflow';

const { workflowId, runId } = mockWorkflow.workflowExecutionInfo.execution;
const historyUrl = `/namespaces/default/workflows/${workflowId}/${runId}/history`;

const downloadModal = (page: Page) => page.locator('#download-history');

const openDownloadModal = async (page: Page) => {
  await page.goto(historyUrl);
  await expect(page.getByTestId('event-summary-row')).toHaveCount(2);
  await page.getByTestId('download').click();
  await expect(downloadModal(page)).toBeVisible();
};

const confirmDownload = (page: Page) =>
  downloadModal(page).getByRole('button', { name: 'Download' }).click();

test.describe('Workflow run detail download', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('eventView', JSON.stringify('feed'));
    });
    await mockWorkflowApis(page);
    await mockEventHistoryApi(page, {
      history: { events: [makeWorkflowStarted(1), makeWorkflowCompleted(2)] },
      nextPageToken: null,
    });
  });

  test('downloads events.json for the Run and closes', async ({ page }) => {
    await openDownloadModal(page);
    await expect(page.getByTestId('view-raw-event-history')).toBeVisible();
    await expect(page.getByTestId('view-raw-event-history')).toHaveAttribute(
      'href',
      `${historyUrl}.json`,
    );

    const download = page.waitForEvent('download');
    await confirmDownload(page);

    expect((await download).suggestedFilename()).toMatch(
      new RegExp(`${runId}.*events\\.json$`),
    );
    await expect(downloadModal(page)).toBeHidden();
  });

  test('shows an error and stays open when the download fails', async ({
    page,
  }) => {
    await openDownloadModal(page);
    await page.route(EVENT_HISTORY_API, (route) =>
      route.fulfill({ status: 503, json: { message: 'unavailable' } }),
    );

    await confirmDownload(page);

    await expect(downloadModal(page).getByRole('alert')).toContainText(
      'Nothing was downloaded.',
    );
    await expect(downloadModal(page)).toBeVisible();
  });
});
