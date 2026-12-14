import { expect, type Page, test } from '@playwright/test';

import {
  chainUrl,
  mockChain,
  type MockRun,
} from '~/test-utilities/mocks/workflow-execution-chain';

const strip = (page: Page) =>
  page.getByRole('group', { name: /^Runs, \d+ loaded$/ });

const card = (page: Page, runId: string) =>
  strip(page).getByRole('button', { name: new RegExp(`^Run ${runId}, `) });

const segments = (page: Page) => page.getByTestId('workflow-row-segment');

const boundaries = (page: Page) => page.getByTestId('run-boundary');

const boundary = (page: Page, runId: string) =>
  page.locator(`[data-testid="run-boundary"][data-run-id="${runId}"]`);

const idleTimeToggle = (page: Page) => page.getByTestId('toggle-idle-time');

const leftOf = async (page: Page, runId: string) => {
  const box = await boundary(page, runId).boundingBox();
  if (!box) {
    throw new Error(`Boundary for ${runId} has no box`);
  }
  return box.x;
};

const hourAt = (hour: number, minute = 0) =>
  new Date(Date.UTC(2024, 0, 1, hour, minute)).toISOString();

const chainWithIdleGaps = (): MockRun[] => [
  {
    runId: 'run-01',
    firstRunId: 'run-01',
    successorRunId: 'run-02',
    activity: 'Work1',
    activityCloseTime: hourAt(0, 5),
    startTime: hourAt(0),
    closeTime: hourAt(0, 5),
  },
  {
    runId: 'run-02',
    firstRunId: 'run-01',
    predecessorRunId: 'run-01',
    successorRunId: 'run-03',
    activity: 'Work2',
    activityCloseTime: hourAt(5, 5),
    startTime: hourAt(5),
    closeTime: hourAt(5, 5),
  },
  {
    runId: 'run-03',
    firstRunId: 'run-01',
    predecessorRunId: 'run-02',
    activity: 'Work3',
    activityCloseTime: hourAt(10, 5),
    startTime: hourAt(10),
    closeTime: hourAt(10, 5),
  },
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await mockChain(page, {
    runs: chainWithIdleGaps(),
    current: () => 'run-03',
  });
  await page.goto(chainUrl('run-01'));
});

test.describe('Workflow execution chain timeline axis', () => {
  test('a range of one shows one workflow row segment and no boundary', async ({
    page,
  }) => {
    await expect(segments(page)).toHaveCount(1);
    await expect(segments(page)).toHaveAccessibleName(
      /^Workflow chain-workflow: /,
    );
    await expect(boundaries(page)).toHaveCount(0);
  });

  test('a range of three shows a segment per Run and two boundaries', async ({
    page,
  }) => {
    await card(page, 'run-01').click({ modifiers: ['Shift'] });

    await expect(segments(page)).toHaveCount(3);
    for (const runId of ['run-01', 'run-02', 'run-03']) {
      await expect(
        page.getByRole('img', {
          name: new RegExp(`^Workflow chain-workflow, run ${runId}: `),
        }),
      ).toBeVisible();
    }
    await expect(boundaries(page)).toHaveCount(2);
    await expect(boundary(page, 'run-02')).toHaveText('run-02');
    await expect(boundary(page, 'run-03')).toHaveText('run-03');
    await expect(
      boundary(page, 'run-02').locator('[data-transition="continuedAsNew"]'),
    ).toBeVisible();
  });

  test('Hide idle time collapses the gap between Runs and keeps its boundary', async ({
    page,
  }) => {
    await card(page, 'run-01').click({ modifiers: ['Shift'] });
    await expect(boundaries(page)).toHaveCount(2);
    await expect(idleTimeToggle(page)).toContainText('Show idle time');
    await expect(boundary(page, 'run-02')).toBeVisible();
    await expect(boundary(page, 'run-03')).toBeVisible();
    const collapsedLeft = await leftOf(page, 'run-02');

    await idleTimeToggle(page).click();

    await expect(idleTimeToggle(page)).toContainText('Hide idle time');
    await expect
      .poll(() => leftOf(page, 'run-02'))
      .toBeGreaterThan(collapsedLeft);
  });
});
