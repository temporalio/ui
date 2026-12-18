import { expect, type Locator, type Page } from '@playwright/test';

export const HINT =
  'Use arrow keys to move between runs, Enter to select, Shift+Enter to extend the selection';

export const strip = (page: Page) =>
  page.getByRole('group', { name: /^Runs, \d+ loaded$/ });

export const card = (page: Page, runId: string) =>
  strip(page).getByRole('button', { name: new RegExp(`^Run ${runId}, `) });

export const cardActions = (page: Page, runId: string) =>
  page.locator(`[data-testid="run-card"][data-run-id="${runId}"]`);

export const timeline = (page: Page) =>
  page.locator('#event-history-timeline-graph');

export const eventRow = (page: Page, activity: string) =>
  timeline(page).getByRole('button', {
    name: new RegExp(`^Event ${activity}:`),
  });

export const previousButton = (page: Page) =>
  page.getByRole('button', { name: 'View previous run' });

export const jumpButton = (page: Page) =>
  page.getByRole('button', { name: /^(Jump to live|View latest run)$/ });

export const announcements = (page: Page) =>
  page.getByTestId('run-strip-announcer-polite');

export const focusedName = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute('aria-label'));

export const expectSelected = (runCard: Locator) =>
  expect(runCard).toHaveAccessibleDescription(/, Selected,/);

/** `runIds` lists the whole range, oldest first. */
export const expectSelectedRuns = async (page: Page, runIds: string[]) => {
  for (const runId of runIds) {
    await expectSelected(card(page, runId));
  }
  const oldestRunId = runIds[0];
  const newestRunId = runIds[runIds.length - 1];
  const rangeName =
    oldestRunId === newestRunId
      ? `Selected run ${newestRunId}`
      : `Selected runs ${oldestRunId} to ${newestRunId}`;
  await expect(strip(page)).toHaveAccessibleDescription(
    new RegExp(`\\. ${rangeName}(, live)?$`),
  );
};

export const selectWholeChain = async (page: Page) => {
  await card(page, 'run-01').click({ modifiers: ['Shift'] });
  await expectSelected(card(page, 'run-01'));
};
