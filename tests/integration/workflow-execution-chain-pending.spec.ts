import { expect, type Page, test } from '@playwright/test';

import {
  chainUrl,
  linearChain,
  mockChain,
} from '~/test-utilities/mocks/workflow-execution-chain';

const card = (page: Page, runId: string) =>
  page
    .getByRole('group', { name: /^Runs, \d+ loaded$/ })
    .getByRole('button', { name: new RegExp(`^Run ${runId}, `) });

const timeline = (page: Page) => page.locator('#event-history-timeline-graph');

const runSegmentLine = (page: Page, runId: string) =>
  page
    .getByRole('img', {
      name: new RegExp(`^Workflow chain-workflow, run ${runId}: `),
    })
    .locator('.tl-line');

const rightEdgeOf = async (locator: ReturnType<Page['locator']>) => {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error('Element has no box');
  }
  return box.x + box.width;
};

test.describe('Workflow execution chain pending rows', () => {
  test('a timer left unfired in a closed Run stops at that Run’s end', async ({
    page,
  }) => {
    const runs = linearChain(3).map((run) =>
      run.runId === 'run-01'
        ? {
            ...run,
            unfiredTimerStartTime: new Date(
              Date.UTC(2024, 0, 1, 0, 30),
            ).toISOString(),
          }
        : run,
    );
    await mockChain(page, { runs, current: () => 'run-03' });
    await page.goto(chainUrl('run-01'));
    await card(page, 'run-01').click({ modifiers: ['Shift'] });
    await expect(
      timeline(page).getByRole('button', { name: /^Event Work1:/ }),
    ).toBeVisible();

    const pendingConnector = timeline(page).locator('.tl-line--dashed');
    await expect(pendingConnector).toHaveCount(1);

    const runEnd = await rightEdgeOf(runSegmentLine(page, 'run-01'));
    const newestRunEnd = await rightEdgeOf(runSegmentLine(page, 'run-03'));
    const connectorEnd = await rightEdgeOf(pendingConnector);

    expect(connectorEnd).toBeLessThan(newestRunEnd);
    expect(Math.abs(connectorEnd - runEnd)).toBeLessThanOrEqual(2);
  });
});
