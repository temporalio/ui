import { expect, type Page, test } from '@playwright/test';

import {
  chainUrl,
  linearChain,
  mockChain,
  type MockRun,
} from '~/test-utilities/mocks/workflow-execution-chain';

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

const timeline = (page: Page) => page.locator('#event-history-timeline-graph');

const row = (page: Page, rowId: string) =>
  timeline(page).locator(`[id="${rowId}"]`);

const eventRow = (page: Page, activity: string) =>
  timeline(page).getByRole('button', {
    name: new RegExp(`^Event ${activity}:`),
  });

const card = (page: Page, runId: string) =>
  page
    .getByRole('group', { name: /^Runs, \d+ loaded$/ })
    .getByRole('button', { name: new RegExp(`^Run ${runId}, `) });

const toggle = (page: Page) => page.getByTestId('toggle-event-groups');

const selectWholeChain = async (page: Page) => {
  await card(page, 'run-01').click({ modifiers: ['Shift'] });
  await expect(row(page, 'run-01:event-group:label:satellite:A')).toBeVisible();
};

test.describe('Workflow execution chain event groups', () => {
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

    await expect(toggle(page)).toHaveText('Hide Event Groups');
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
    await expect(row(page, 'run-02:event-group:label:satellite:B')).toHaveCount(
      0,
    );

    await toggle(page).click();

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

    await expect(page.getByTestId('selected-event-group-header')).toBeVisible();
    await expect(oldestRunGroup).toHaveAttribute('aria-expanded', 'true');
    await expect(
      row(page, 'run-03:event-group:label:satellite:A'),
    ).toHaveAttribute('aria-expanded', 'false');
    await expect(eventRow(page, 'Work1')).toBeVisible();
    await expect(eventRow(page, 'Work3')).toHaveCount(0);
  });
});
