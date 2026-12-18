import { expect, type Page, test } from '@playwright/test';

import {
  announcements,
  card,
  cardActions,
  eventRow,
  expectSelected,
  expectSelectedRuns,
  focusedName,
  HINT,
  jumpButton,
  previousButton,
  strip,
} from '~/test-utilities/chain-page';
import {
  chainUrl,
  deferred,
  linearChain,
  mockChain,
  mockLiveChain,
} from '~/test-utilities/mocks/workflow-execution-chain';

const shiftClick = (page: Page, runId: string) =>
  card(page, runId).click({ modifiers: ['Shift'] });

const historyLength = (page: Page) => page.evaluate(() => history.length);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
});

test.describe('Workflow execution chain Run range', () => {
  test.describe('selecting', () => {
    test('a click selects a range of one without touching the URL or history', async ({
      page,
    }) => {
      await mockChain(page, { runs: linearChain(5), current: () => 'run-05' });
      await page.goto(chainUrl('run-01', '?sort=ascending'));
      await expectSelectedRuns(page, ['run-05']);
      const url = page.url();
      const entries = await historyLength(page);

      await card(page, 'run-02').click();

      await expectSelectedRuns(page, ['run-02']);
      await expect(announcements(page)).toContainText('Showing run run-02');
      await expect(strip(page)).toHaveAccessibleDescription(
        `${HINT}. Selected run run-02`,
      );
      await expect(strip(page).locator('[aria-current]')).toHaveCount(0);
      await expect(eventRow(page, 'Work2')).toBeVisible();
      expect(page.url()).toBe(url);
      expect(await historyLength(page)).toBe(entries);
    });

    test('shift-click extends either end and names the range', async ({
      page,
    }) => {
      await mockChain(page, { runs: linearChain(5), current: () => 'run-05' });
      await page.goto(chainUrl('run-01'));

      await card(page, 'run-03').click();
      await shiftClick(page, 'run-01');

      await expectSelectedRuns(page, ['run-01', 'run-02', 'run-03']);
      await expect(announcements(page)).toContainText(
        'Showing runs run-01 to run-03',
      );
      await expect(strip(page)).toHaveAccessibleDescription(
        `${HINT}. Selected runs run-01 to run-03`,
      );
      await expect(eventRow(page, 'Work1')).toBeVisible();
      await expect(eventRow(page, 'Work3')).toBeVisible();

      await shiftClick(page, 'run-04');

      await expectSelectedRuns(page, ['run-01', 'run-02', 'run-03', 'run-04']);
      await expect(announcements(page)).toContainText(
        'Showing runs run-01 to run-04',
      );
      await expect(eventRow(page, 'Work4')).toBeVisible();
      await expect(strip(page).locator('[aria-current]')).toHaveCount(0);
    });

    test('extending a Live range keeps it live', async ({ page }) => {
      await mockChain(page, {
        runs: linearChain(5, { open: true }),
        current: () => 'run-05',
      });
      await page.goto(chainUrl('run-01'));
      await expect(strip(page)).toHaveAccessibleDescription(
        `${HINT}. Selected run run-05, live`,
      );

      await shiftClick(page, 'run-03');

      await expectSelectedRuns(page, ['run-03', 'run-04', 'run-05']);
      await expect(strip(page)).toHaveAccessibleDescription(
        `${HINT}. Selected runs run-03 to run-05, live`,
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

    test('is one tab stop at the newest end; arrows move focus, Enter selects and Shift extends', async ({
      page,
    }) => {
      await mockChain(page, { runs: linearChain(5), current: () => 'run-05' });
      await page.goto(chainUrl('run-01'));

      await expect(strip(page)).toHaveAccessibleName('Runs, 5 loaded');
      await expect(
        strip(page).locator('button[aria-label^="Run "][tabindex="0"]'),
      ).toHaveCount(1);
      await previousButton(page).focus();
      await page.keyboard.press('Tab');
      expect(await focusedName(page)).toMatch(/^Run run-05, /);

      await page.keyboard.press('ArrowLeft');
      expect(await focusedName(page)).toMatch(/^Run run-04, /);
      await expectSelectedRuns(page, ['run-05']);

      await page.keyboard.press('Tab');
      await expect(
        cardActions(page, 'run-04').getByRole('button', {
          name: 'Copy Run ID',
        }),
      ).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(
        cardActions(page, 'run-04').getByRole('link', {
          name: 'Go to run page',
        }),
      ).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(jumpButton(page)).toBeFocused();

      await page.keyboard.press('Shift+Tab');
      await expect(
        cardActions(page, 'run-05').getByRole('link', {
          name: 'Go to run page',
        }),
      ).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Shift+Tab');
      await expect(card(page, 'run-05')).toBeFocused();

      await page.keyboard.press('Home');
      await expect(card(page, 'run-01')).toBeFocused();
      await page.keyboard.press('End');
      await expect(card(page, 'run-05')).toBeFocused();

      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Enter');
      await expectSelectedRuns(page, ['run-03']);

      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Shift+Enter');
      await expectSelectedRuns(page, ['run-02', 'run-03']);
      await expect(announcements(page)).toContainText(
        'Showing runs run-02 to run-03',
      );

      await previousButton(page).focus();
      await page.keyboard.press('Tab');
      expect(await focusedName(page)).toMatch(/^Run run-03, /);

      await page.keyboard.press('End');
      await page.keyboard.press('Shift+Space');
      await expectSelectedRuns(page, ['run-02', 'run-03', 'run-04', 'run-05']);
      await expect(announcements(page)).toContainText(
        'Showing runs run-02 to run-05',
      );
    });

    test('‹ walks back past the window; Shift+‹ extends the range and ‹ selects the previous Run alone', async ({
      page,
    }) => {
      await mockChain(page, { runs: linearChain(12), current: () => 'run-12' });
      await page.goto(chainUrl('run-01'));

      await expect(strip(page)).toHaveAccessibleName('Runs, 10 loaded');
      await card(page, 'run-04').click();
      await shiftClick(page, 'run-03');

      await previousButton(page).click({ modifiers: ['Shift'] });

      await expect(strip(page)).toHaveAccessibleName('Runs, 12 loaded');
      await expectSelectedRuns(page, ['run-02', 'run-03', 'run-04']);
      await expect(announcements(page)).toContainText(
        'Showing runs run-02 to run-04',
      );

      await previousButton(page).click();

      await expectSelectedRuns(page, ['run-01']);
      await expect(announcements(page)).toContainText('Showing run run-01');
    });

    test('a click while ‹ walks back keeps the clicked Run selected', async ({
      page,
    }) => {
      const walk = deferred();
      const runs = linearChain(12);
      runs[1] = { ...runs[1], describeRelease: walk.promise };
      await mockChain(page, { runs, current: () => 'run-12' });
      await page.goto(chainUrl('run-01'));

      await expect(strip(page)).toHaveAccessibleName('Runs, 10 loaded');
      await card(page, 'run-03').click();
      await previousButton(page).click();
      await expect(page.getByTestId('run-card-loading-older')).toBeVisible();

      await card(page, 'run-05').click();
      walk.resolve();

      await expect(strip(page)).toHaveAccessibleName('Runs, 12 loaded');
      await expectSelectedRuns(page, ['run-05']);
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

      await expectSelectedRuns(page, ['run-05']);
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

  test.describe('hand-off', () => {
    test('adds the successor to the timeline on a Live hand-off', async ({
      page,
    }) => {
      const { handOff } = await mockLiveChain(page, 2);
      await page.goto(chainUrl('run-01'));
      await expect(eventRow(page, 'Work1')).toBeVisible();

      await handOff();

      await expect(eventRow(page, 'Work2')).toBeVisible();
      await expect(eventRow(page, 'Work1')).toBeVisible();
      await expect(announcements(page)).toContainText(
        'Added latest run run-02',
      );
    });

    test('keeps a pinned range through a hand-off and flags the newer Run', async ({
      page,
    }) => {
      const { handOff } = await mockLiveChain(page, 3);
      await page.goto(chainUrl('run-01'));
      await handOff();

      await card(page, 'run-01').click();
      await expect(eventRow(page, 'Work2')).toHaveCount(0);
      await expect(eventRow(page, 'Work1')).toBeVisible();

      await handOff();

      await expect(card(page, 'run-03')).toBeVisible();
      await expectSelected(card(page, 'run-01'));
      await expect(announcements(page)).toContainText('Newer run available');
      await expect(page.getByTestId('newer-run-indicator')).toBeVisible();
      await expect(eventRow(page, 'Work1')).toBeVisible();
      await expect(eventRow(page, 'Work2')).toHaveCount(0);
      await expect(eventRow(page, 'Work3')).toHaveCount(0);
    });
  });
});
