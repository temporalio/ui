import { expect, type Page, test } from '@playwright/test';

import {
  card,
  eventRow,
  selectWholeChain,
  timeline,
} from '~/test-utilities/chain-page';
import {
  chainUrl,
  linearChain,
  mockChain,
  type MockRun,
} from '~/test-utilities/mocks/workflow-execution-chain';

const segments = (page: Page) =>
  page.getByRole('img', { name: /^Workflow chain-workflow/ });

const runSegment = (page: Page, runId: string) =>
  page.getByRole('img', {
    name: new RegExp(`^Workflow chain-workflow, run ${runId}: `),
  });

const segmentStartOf = async (page: Page, runId: string) => {
  const box = await runSegment(page, runId).locator('.tl-line').boundingBox();
  if (!box) {
    throw new Error(`Workflow row segment for ${runId} has no box`);
  }
  return box.x;
};

const hourAt = (hour: number, minute = 0) =>
  new Date(Date.UTC(2024, 0, 1, hour, minute)).toISOString();

const chainWithIdleGaps = (): MockRun[] =>
  linearChain(3).map((run, index) => ({
    ...run,
    activityCloseTime: hourAt(index * 5, 5),
    startTime: hourAt(index * 5),
    closeTime: hourAt(index * 5, 5),
  }));

const eventGroupsByRun: Record<string, string> = {
  'run-01': 'satellite:A',
  'run-02': 'satellite:B',
  'run-03': 'satellite:A',
};

const chainWithEventGroups = (): MockRun[] =>
  linearChain(3).map((run) => ({
    ...run,
    activityEventGroup: eventGroupsByRun[run.runId],
  }));

const row = (page: Page, rowId: string) =>
  timeline(page).locator(`[id="${rowId}"]`);

const eventGroupsToggle = (page: Page) =>
  page.getByTestId('toggle-event-groups');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
});

test.describe('Workflow execution chain timeline', () => {
  test.describe('axis', () => {
    test.beforeEach(async ({ page }) => {
      await mockChain(page, {
        runs: chainWithIdleGaps(),
        current: () => 'run-03',
      });
      await page.goto(chainUrl('run-01'));
    });

    test('a range of one shows one workflow row segment', async ({ page }) => {
      await expect(segments(page)).toHaveCount(1);
      await expect(segments(page)).toHaveAccessibleName(
        /^Workflow chain-workflow: /,
      );
      await expect(page.getByTestId('run-heading')).toHaveCount(0);
    });

    test('a range of three puts each Run on its own row, newest first by default, each under its heading', async ({
      page,
    }) => {
      await card(page, 'run-01').click({ modifiers: ['Shift'] });

      await expect(segments(page)).toHaveCount(3);
      await expect(page.getByTestId('run-heading')).toHaveText([
        'Run ID: run-03',
        'Run ID: run-02',
        'Run ID: run-01',
      ]);
    });

    test('Hide idle time collapses the gap between Runs', async ({ page }) => {
      const idleTimeToggle = page.getByTestId('toggle-idle-time');
      await card(page, 'run-01').click({ modifiers: ['Shift'] });
      await expect(segments(page)).toHaveCount(3);
      await expect(idleTimeToggle).toContainText('Show idle time');
      await expect(runSegment(page, 'run-02')).toBeVisible();
      const collapsedStart = await segmentStartOf(page, 'run-02');

      await idleTimeToggle.click();

      await expect(idleTimeToggle).toContainText('Hide idle time');
      await expect
        .poll(() => segmentStartOf(page, 'run-02'))
        .toBeGreaterThan(collapsedStart);
    });
  });

  test.describe('event groups', () => {
    test.beforeEach(async ({ page }) => {
      await mockChain(page, {
        runs: chainWithEventGroups(),
        current: () => 'run-03',
      });
    });

    test('shows the event group controls, one option per key', async ({
      page,
    }) => {
      await page.goto(chainUrl('run-01', '?sort=ascending'));
      await selectWholeChain(page);

      await expect(eventGroupsToggle(page)).toHaveText('Hide Event Groups');
      await expect(
        row(page, 'run-01:event-group:label:satellite:A'),
      ).toBeVisible();
      await expect(
        row(page, 'run-02:event-group:label:satellite:B'),
      ).toBeVisible();
      await expect(
        row(page, 'run-03:event-group:label:satellite:A'),
      ).toBeVisible();

      await page
        .locator('button[aria-controls="event-group-filter-menu"]')
        .click();
      const options = page
        .locator('#event-group-filter-menu')
        .getByRole('menuitem', { name: /satellite:/ });
      await expect(options).toHaveCount(2);
      await expect(options.nth(0)).toContainText('satellite:A');
      await expect(options.nth(1)).toContainText('satellite:B');
    });

    test('filters each Run by ?groups=', async ({ page }) => {
      await page.goto(
        chainUrl('run-01', '?sort=ascending&groups=label:satellite:A'),
      );
      await selectWholeChain(page);

      await expect(
        row(page, 'run-03:event-group:label:satellite:A'),
      ).toBeVisible();
      await expect(
        row(page, 'run-02:event-group:label:satellite:B'),
      ).toHaveCount(0);

      await eventGroupsToggle(page).click();

      await expect(eventRow(page, 'Work1')).toBeVisible();
      await expect(eventRow(page, 'Work3')).toBeVisible();
      await expect(eventRow(page, 'Work2')).toHaveCount(0);
    });

    test('opens a selected event group in its own Run’s section', async ({
      page,
    }) => {
      await page.goto(chainUrl('run-01', '?sort=ascending'));
      await selectWholeChain(page);

      const oldestRunGroup = row(page, 'run-01:event-group:label:satellite:A');
      await oldestRunGroup.click();

      await expect(
        page.getByTestId('selected-event-group-header'),
      ).toBeVisible();
      await expect(oldestRunGroup).toHaveAttribute('aria-expanded', 'true');
      await expect(
        row(page, 'run-03:event-group:label:satellite:A'),
      ).toHaveAttribute('aria-expanded', 'false');
      await expect(eventRow(page, 'Work1')).toBeVisible();
      await expect(eventRow(page, 'Work3')).toHaveCount(0);
    });
  });
});
