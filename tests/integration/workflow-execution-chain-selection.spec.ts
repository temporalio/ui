import { expect, type Page, test } from '@playwright/test';

import {
  chainUrl,
  linearChain,
  mockChain,
} from '~/test-utilities/mocks/workflow-execution-chain';

const strip = (page: Page) =>
  page.getByRole('group', { name: /^Runs, \d+ loaded$/ });

const card = (page: Page, runId: string) =>
  strip(page).getByRole('button', { name: new RegExp(`^Run ${runId}, `) });

const eventRow = (page: Page, activity: string) =>
  page.getByRole('button', { name: new RegExp(`^Event ${activity}:`) });

const previousButton = (page: Page) =>
  page.getByRole('button', { name: 'View previous run' });

const jumpButton = (page: Page) =>
  page.getByRole('button', { name: /^(Jump to live|View latest run)$/ });

const announcements = (page: Page) =>
  page.getByTestId('run-strip-announcer-polite');

const focusedName = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute('aria-label'));

const runIds = (count: number) =>
  Array.from(
    { length: count },
    (_, index) => `run-${String(index + 1).padStart(2, '0')}`,
  );

const expectRange = async (
  page: Page,
  count: number,
  oldest: number,
  newest: number,
) => {
  for (const [index, runId] of runIds(count).entries()) {
    const inRange = index + 1 >= oldest && index + 1 <= newest;
    if (inRange) {
      await expect(card(page, runId)).toHaveAccessibleDescription(
        /, Selected,/,
      );
      continue;
    }
    await expect(card(page, runId)).not.toHaveAccessibleDescription(
      /, Selected,/,
    );
  }
};

const shiftClick = (page: Page, runId: string) =>
  card(page, runId).click({ modifiers: ['Shift'] });

const HINT =
  'Use arrow keys to move between runs, Enter to select, Shift+Enter to extend the selection';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
});

test.describe('Workflow execution chain range selection', () => {
  test('a click selects a range of one without aria-current', async ({
    page,
  }) => {
    await mockChain(page, { runs: linearChain(5), current: () => 'run-05' });
    await page.goto(chainUrl('run-01'));

    await card(page, 'run-02').click();

    await expectRange(page, 5, 2, 2);
    await expect(announcements(page)).toContainText('Showing run run-02');
    await expect(strip(page)).toHaveAccessibleDescription(
      `${HINT}. Selected run run-02`,
    );
    await expect(strip(page).locator('[aria-current]')).toHaveCount(0);
    await expect(eventRow(page, 'Work2')).toBeVisible();
  });

  test('shift-click extends either end and names the range', async ({
    page,
  }) => {
    await mockChain(page, { runs: linearChain(5), current: () => 'run-05' });
    await page.goto(chainUrl('run-01'));

    await card(page, 'run-03').click();
    await shiftClick(page, 'run-01');

    await expectRange(page, 5, 1, 3);
    await expect(announcements(page)).toContainText(
      'Showing runs run-01 to run-03',
    );
    await expect(strip(page)).toHaveAccessibleDescription(
      `${HINT}. Selected runs run-01 to run-03`,
    );
    await expect(eventRow(page, 'Work1')).toBeVisible();
    await expect(eventRow(page, 'Work3')).toBeVisible();

    await shiftClick(page, 'run-04');

    await expectRange(page, 5, 1, 4);
    await expect(announcements(page)).toContainText(
      'Showing runs run-01 to run-04',
    );
    await expect(eventRow(page, 'Work4')).toBeVisible();
    await expect(strip(page).locator('[aria-current]')).toHaveCount(0);
  });

  test('shift-click inside the range shrinks it from the nearer end', async ({
    page,
  }) => {
    await mockChain(page, { runs: linearChain(5), current: () => 'run-05' });
    await page.goto(chainUrl('run-01'));

    await card(page, 'run-01').click();
    await shiftClick(page, 'run-05');
    await expectRange(page, 5, 1, 5);

    await shiftClick(page, 'run-04');
    await expectRange(page, 5, 1, 4);
    await expect(eventRow(page, 'Work5')).toHaveCount(0);

    await shiftClick(page, 'run-02');
    await expectRange(page, 5, 2, 4);
    await expect(eventRow(page, 'Work1')).toHaveCount(0);
  });

  test('a tie moves the oldest end and keeps a Live range live', async ({
    page,
  }) => {
    await mockChain(page, {
      runs: linearChain(5, { open: true }),
      current: () => 'run-05',
    });
    await page.goto(chainUrl('run-01'));

    await expect(strip(page)).toHaveAccessibleDescription(
      `${HINT}. Selected run run-05, live`,
    );

    await shiftClick(page, 'run-03');
    await expectRange(page, 5, 3, 5);

    await shiftClick(page, 'run-04');

    await expectRange(page, 5, 4, 5);
    await expect(strip(page)).toHaveAccessibleDescription(
      `${HINT}. Selected runs run-04 to run-05, live`,
    );
    await expect(jumpButton(page)).toHaveAttribute('aria-disabled', 'true');
  });

  test('a closed chain is never described as live', async ({ page }) => {
    await mockChain(page, { runs: linearChain(3), current: () => 'run-03' });
    await page.goto(chainUrl('run-01'));

    await expect(strip(page)).toHaveAccessibleDescription(
      `${HINT}. Selected run run-03`,
    );
  });

  test('Shift+Enter and Shift+Space extend the range', async ({ page }) => {
    await mockChain(page, { runs: linearChain(5), current: () => 'run-05' });
    await page.goto(chainUrl('run-01'));

    await card(page, 'run-03').click();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+Enter');

    await expectRange(page, 5, 2, 3);
    await expect(announcements(page)).toContainText(
      'Showing runs run-02 to run-03',
    );

    await page.keyboard.press('End');
    await page.keyboard.press('Shift+Space');

    await expectRange(page, 5, 2, 5);
    await expect(announcements(page)).toContainText(
      'Showing runs run-02 to run-05',
    );
  });

  test('‹ selects the Run before the oldest end and Shift+‹ extends to it', async ({
    page,
  }) => {
    await mockChain(page, { runs: linearChain(5), current: () => 'run-05' });
    await page.goto(chainUrl('run-01'));

    await card(page, 'run-04').click();
    await shiftClick(page, 'run-03');
    await expectRange(page, 5, 3, 4);

    await previousButton(page).click({ modifiers: ['Shift'] });

    await expectRange(page, 5, 2, 4);
    await expect(announcements(page)).toContainText(
      'Showing runs run-02 to run-04',
    );

    await previousButton(page).click();

    await expectRange(page, 5, 1, 1);
    await expect(announcements(page)).toContainText('Showing run run-01');
  });

  test('Shift+‹ walks back past the window and extends the range', async ({
    page,
  }) => {
    await mockChain(page, { runs: linearChain(12), current: () => 'run-12' });
    await page.goto(chainUrl('run-01'));

    await expect(strip(page)).toHaveAccessibleName('Runs, 10 loaded');
    await card(page, 'run-04').click();
    await shiftClick(page, 'run-03');

    await previousButton(page).click({ modifiers: ['Shift'] });

    await expect(strip(page)).toHaveAccessibleName('Runs, 12 loaded');
    await expectRange(page, 12, 2, 4);
  });

  test('→| selects the Latest Run alone', async ({ page }) => {
    await mockChain(page, {
      runs: linearChain(5, { open: true }),
      current: () => 'run-05',
    });
    await page.goto(chainUrl('run-01'));

    await card(page, 'run-02').click();
    await shiftClick(page, 'run-04');
    await expect(page.getByTestId('run-ruler-pinned')).toBeVisible();

    await jumpButton(page).click();

    await expectRange(page, 5, 5, 5);
    await expect(announcements(page)).toContainText('Showing run run-05');
    await expect(strip(page)).toHaveAccessibleDescription(
      `${HINT}. Selected run run-05, live`,
    );
    await expect(page.getByTestId('run-ruler-pinned')).toHaveCount(0);
  });

  test('the ruler band covers the whole range', async ({ page }) => {
    await mockChain(page, { runs: linearChain(5), current: () => 'run-05' });
    await page.goto(chainUrl('run-01'));

    await card(page, 'run-02').click();
    const band = page.getByTestId('run-ruler-band');
    const singleWidth = (await band.boundingBox())?.width ?? 0;

    await shiftClick(page, 'run-04');

    await expect
      .poll(async () => (await band.boundingBox())?.width ?? 0)
      .toBeGreaterThan(singleWidth * 2);
  });

  test('the tab stop resets to the newest end', async ({ page }) => {
    await mockChain(page, { runs: linearChain(5), current: () => 'run-05' });
    await page.goto(chainUrl('run-01'));

    await shiftClick(page, 'run-02');
    await expectRange(page, 5, 2, 5);
    expect(await focusedName(page)).toMatch(/^Run run-02, /);

    await previousButton(page).focus();
    await page.keyboard.press('Tab');

    expect(await focusedName(page)).toMatch(/^Run run-05, /);
  });

  test('a Shift change keeps the open panel while its row is in the range', async ({
    page,
  }) => {
    await mockChain(page, { runs: linearChain(5), current: () => 'run-05' });
    await page.goto(chainUrl('run-01'));

    await card(page, 'run-04').click();
    await eventRow(page, 'Work4').click();
    const closePanel = page.getByRole('button', { name: 'Close' });
    await expect(closePanel).toBeVisible();

    await shiftClick(page, 'run-03');

    await expect(eventRow(page, 'Work3')).toBeVisible();
    await expect(closePanel).toBeVisible();

    await card(page, 'run-02').click();

    await expect(closePanel).toHaveCount(0);
  });
});
