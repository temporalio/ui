import { expect, type Page, test } from '@playwright/test';

import {
  chainUrl,
  deferred,
  detailValue,
  mockChain,
  type MockRun,
} from '~/test-utilities/mocks/workflow-execution-chain';

const runIdAt = (index: number) => `run-${String(index + 1).padStart(2, '0')}`;

const eventRow = (page: Page, activity: string) =>
  page.getByRole('button', { name: new RegExp(`^Event ${activity}:`) });

const card = (page: Page, runId: string) =>
  page
    .getByRole('group', { name: /^Runs, \d+ loaded$/ })
    .getByRole('button', { name: new RegExp(`^Run ${runId}, `) });

const latestRunLink = (page: Page, runId: string) =>
  detailValue(page, 'Latest run').getByRole('link', { name: runId });

/**
 * A chain that starts with only its first Run open and hands off to the next
 * Run each time `handOff` is called.
 */
const mockLiveChain = async (page: Page, count: number) => {
  const releases = Array.from({ length: count - 1 }, () => deferred());
  const runs: MockRun[] = Array.from({ length: count }, (_, index) => ({
    runId: runIdAt(index),
    firstRunId: runIdAt(0),
    predecessorRunId: index > 0 ? runIdAt(index - 1) : undefined,
    successorRunId: index < count - 1 ? runIdAt(index + 1) : undefined,
    activity: `Work${index + 1}`,
    startTime: new Date(Date.UTC(2024, 0, 1, index)).toISOString(),
    open: true,
    release: releases[index]?.promise,
  }));
  let latestIndex = 0;
  await mockChain(page, { runs, current: () => runIdAt(latestIndex) });

  const handOff = async () => {
    latestIndex += 1;
    releases[latestIndex - 1].resolve();
    await expect(latestRunLink(page, runIdAt(latestIndex))).toBeVisible();
  };

  return { handOff };
};

test.describe('Workflow execution chain Run range', () => {
  test('adds the successor to the timeline on a Live hand-off', async ({
    page,
  }) => {
    const { handOff } = await mockLiveChain(page, 3);
    await page.goto(chainUrl(runIdAt(0)));
    await expect(eventRow(page, 'Work1')).toBeVisible();

    await handOff();
    await expect(eventRow(page, 'Work2')).toBeVisible();
    await expect(eventRow(page, 'Work1')).toBeVisible();
    await expect(page.getByTestId('run-strip-announcer-polite')).toContainText(
      'Now showing latest run run-02',
    );

    await handOff();
    await expect(eventRow(page, 'Work3')).toBeVisible();
    await expect(eventRow(page, 'Work2')).toBeVisible();
    await expect(eventRow(page, 'Work1')).toBeVisible();
  });

  test('keeps a pinned range through a hand-off', async ({ page }) => {
    const { handOff } = await mockLiveChain(page, 3);
    await page.goto(chainUrl(runIdAt(0)));
    await handOff();

    await card(page, runIdAt(0)).click();
    await expect(eventRow(page, 'Work2')).toHaveCount(0);
    await expect(eventRow(page, 'Work1')).toBeVisible();

    await handOff();

    await expect(card(page, runIdAt(2))).toBeVisible();
    await expect(card(page, runIdAt(0))).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(eventRow(page, 'Work1')).toBeVisible();
    await expect(eventRow(page, 'Work2')).toHaveCount(0);
    await expect(eventRow(page, 'Work3')).toHaveCount(0);
  });

  test('slides the oldest end when a Live range passes 11 Runs', async ({
    page,
  }) => {
    test.slow();
    const { handOff } = await mockLiveChain(page, 12);
    await page.goto(chainUrl(runIdAt(0)));
    await expect(eventRow(page, 'Work1')).toBeVisible();

    for (let handOffCount = 0; handOffCount < 10; handOffCount++) {
      await handOff();
    }
    await expect(eventRow(page, 'Work11')).toBeAttached();
    await expect(eventRow(page, 'Work1')).toBeAttached();

    await handOff();

    await expect(eventRow(page, 'Work12')).toBeAttached();
    await expect(eventRow(page, 'Work2')).toBeAttached();
    await expect(eventRow(page, 'Work1')).toHaveCount(0);
  });

  test('keeps the open details panel through a hand-off', async ({ page }) => {
    const { handOff } = await mockLiveChain(page, 2);
    await page.goto(chainUrl(runIdAt(0)));

    await eventRow(page, 'Work1').click();
    const closePanel = page.getByRole('button', { name: 'Close' });
    await expect(closePanel).toBeVisible();

    await handOff();

    await expect(eventRow(page, 'Work2')).toBeVisible();
    await expect(closePanel).toBeVisible();
  });
});
