import { expect, type Page, test } from '@playwright/test';

import {
  announcements,
  card,
  cardActions,
  expectSelected,
  jumpButton,
  previousButton,
  strip,
} from '~/test-utilities/chain-page';
import {
  chainUrl,
  closedChain,
  deferred,
  detailValue,
  linearChain,
  mockChain,
  type MockRun,
} from '~/test-utilities/mocks/workflow-execution-chain';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
});

test.describe('Workflow execution chain Run strip', () => {
  test('opens the legend from beside the Run Details heading', async ({
    page,
  }) => {
    await mockChain(page, { runs: closedChain(), current: () => 'run-b' });
    await page.goto(chainUrl('run-a'));

    const section = page.getByTestId('run-strip');
    await expect(
      section.getByRole('heading', {
        level: 2,
        name: /^Run Details\s*\(\d+ latest runs? loaded\)$/,
      }),
    ).toBeVisible();
    await section.getByRole('button', { name: 'Event history legend' }).focus();
    await expect(
      page.getByRole('tooltip').filter({ hasText: 'Event Types' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Event history legend' }),
    ).toHaveCount(1);
  });

  test('clicking the Latest card returns to live mode', async ({ page }) => {
    await mockChain(page, { runs: closedChain(), current: () => 'run-b' });
    await page.goto(chainUrl('run-a'));

    await card(page, 'run-a').click();
    await expect(page.getByTestId('run-ruler-pinned')).toBeVisible();
    await expect(jumpButton(page)).not.toHaveAttribute('aria-disabled');

    await card(page, 'run-b').click();

    await expectSelected(card(page, 'run-b'));
    await expect(page.getByTestId('run-ruler-pinned')).toHaveCount(0);
    await expect(jumpButton(page)).toHaveAttribute('aria-disabled', 'true');
  });

  test('ignores a ?run= and opens in live mode', async ({ page }) => {
    await mockChain(page, { runs: closedChain(), current: () => 'run-b' });
    await page.goto(chainUrl('run-a', '?run=run-a'));

    await expectSelected(card(page, 'run-b'));
    await expect(card(page, 'run-a')).not.toHaveAccessibleDescription(
      /, Selected,/,
    );
    await expect(page.getByTestId('run-ruler-pinned')).toHaveCount(0);
    await expect(jumpButton(page)).toHaveAttribute('aria-disabled', 'true');
  });

  test('‹ selects the previous Run and walks back past the window', async ({
    page,
  }) => {
    await mockChain(page, { runs: linearChain(12), current: () => 'run-12' });
    await page.goto(chainUrl('run-01'));

    await expect(strip(page)).toHaveAccessibleName('Runs, 10 loaded');
    await card(page, 'run-04').click();

    await previousButton(page).click();

    await expectSelected(card(page, 'run-03'));

    await previousButton(page).click();

    await expect(strip(page)).toHaveAccessibleName('Runs, 12 loaded');
    await expectSelected(card(page, 'run-02'));
    await expect(announcements(page)).toContainText('Loaded 2 older runs');

    await previousButton(page).click();

    await expectSelected(card(page, 'run-01'));
    await expect(previousButton(page)).toHaveAttribute('aria-disabled', 'true');
    await previousButton(page).hover();
    await expect(
      page.getByRole('tooltip').filter({ hasText: 'Start of chain' }),
    ).toBeVisible();
  });

  test('‹ selects the previous Run before the rest of the walk loads', async ({
    page,
  }) => {
    const walk = deferred();
    const runs = linearChain(12);
    runs[0] = { ...runs[0], describeRelease: walk.promise };
    await mockChain(page, { runs, current: () => 'run-12' });
    await page.goto(chainUrl('run-01'));

    await expect(strip(page)).toHaveAccessibleName('Runs, 10 loaded');
    await card(page, 'run-03').click();
    await previousButton(page).click();

    await expectSelected(card(page, 'run-02'));
    await expect(page.getByTestId('run-card-loading-older')).toBeVisible();

    walk.resolve();

    await expect(strip(page)).toHaveAccessibleName('Runs, 12 loaded');
    await expect(page.getByTestId('run-card-loading-older')).toHaveCount(0);
    await expectSelected(card(page, 'run-02'));
    await expect(card(page, 'run-02')).toBeInViewport();
  });

  test('‹ is disabled past retention', async ({ page }) => {
    const [, latest] = closedChain();
    await mockChain(page, { runs: [latest], current: () => 'run-b' });
    await page.goto(chainUrl('run-a'));

    await expect(card(page, 'run-b')).toBeVisible();
    await expect(previousButton(page)).toHaveAttribute('aria-disabled', 'true');
    await previousButton(page).hover();
    await expect(
      page.getByRole('tooltip').filter({ hasText: 'Past retention' }),
    ).toBeVisible();

    await previousButton(page).dispatchEvent('click');
    await expectSelected(card(page, 'run-b'));
  });

  test('→| is disabled in live mode with a tooltip saying why', async ({
    page,
  }) => {
    const runs: MockRun[] = [
      {
        runId: 'run-a',
        firstRunId: 'run-a',
        activity: 'WorkA',
        startTime: '2024-01-01T00:00:00.000Z',
        open: true,
      },
    ];
    await mockChain(page, { runs, current: () => 'run-a' });
    await page.goto(chainUrl('run-a'));

    const jump = page.getByRole('button', { name: 'Jump to live' });
    await expect(jump).toHaveAttribute('aria-disabled', 'true');
    await jump.hover();
    await expect(
      page.getByRole('tooltip').filter({ hasText: 'Viewing live' }),
    ).toBeVisible();
    await expect(page.getByTestId('run-ruler-now')).toBeVisible();
  });

  test('→| reads "View latest run" once the chain is closed', async ({
    page,
  }) => {
    await mockChain(page, { runs: closedChain(), current: () => 'run-b' });
    await page.goto(chainUrl('run-a'));

    await expect(detailValue(page, 'Chain Status')).toHaveText('Closed');
    await expect(page.getByTestId('run-strip-status')).not.toContainText(
      'Chain closed',
    );
    const jump = page.getByRole('button', { name: 'View latest run' });
    await expect(jump).toHaveAttribute('aria-disabled', 'true');
    await jump.hover();
    await expect(
      page.getByRole('tooltip').filter({ hasText: 'Viewing the latest run' }),
    ).toBeVisible();

    await card(page, 'run-a').click();
    await expect(jump).not.toHaveAttribute('aria-disabled');
  });

  test('shows a card error and retries it', async ({ page }) => {
    const runs = linearChain(3);
    runs[0].historyErrorStatus = 503;
    await mockChain(page, { runs, current: () => 'run-03' });
    await page.goto(chainUrl('run-01'));

    const failed = cardActions(page, 'run-01');
    await expect(failed).toContainText("Couldn't load events");
    await expect(card(page, 'run-01')).toHaveAccessibleDescription(
      /couldn't load events/,
    );
    await expect(card(page, 'run-02')).not.toHaveAccessibleDescription(
      /couldn't load events/,
    );

    runs[0].historyErrorStatus = undefined;
    await failed.getByRole('button', { name: 'Retry' }).click();

    await expect(failed).not.toContainText("Couldn't load events");
    await expect(card(page, 'run-01')).toHaveAccessibleDescription(
      /1 activity/,
    );
  });

  test('names and describes each card', async ({ page }) => {
    const runs = linearChain(3);
    runs[1].continueAsNewInitiator = 'CONTINUE_AS_NEW_INITIATOR_RETRY';
    await mockChain(page, { runs, current: () => 'run-03' });
    await page.goto(chainUrl('run-01'));

    await expect(card(page, 'run-03')).toHaveAccessibleName(
      'Run run-03, Completed, latest, 1h',
    );
    await expect(card(page, 'run-02')).toHaveAccessibleName(
      'Run run-02, Continued as New, 1h',
    );
    const description =
      /run-02, 1 activity, Continued from previous run by retry/;
    await expect(card(page, 'run-02')).toHaveAccessibleDescription(description);
    await expect(
      page.locator('[data-testid="run-transition"][data-transition="retry"]'),
    ).toHaveCount(1);
    await expect(card(page, 'run-01')).toHaveAccessibleDescription(
      /Start of chain$/,
    );
  });

  test('describes the incoming transition of the oldest loaded card', async ({
    page,
  }) => {
    const runs = linearChain(12);
    runs[2].continueAsNewInitiator = 'CONTINUE_AS_NEW_INITIATOR_RETRY';
    await mockChain(page, { runs, current: () => 'run-12' });
    await page.goto(chainUrl('run-01'));

    await expect(strip(page)).toHaveAccessibleName('Runs, 10 loaded');
    await expect(card(page, 'run-03')).toHaveAccessibleDescription(
      /Continued from previous run by retry$/,
    );
    await expect(page.getByTestId('run-transition')).toHaveCount(9);
  });

  test('keeps cards and markers still while the live Run ticks', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2024-01-01T03:00:17.000Z') });
    await mockChain(page, {
      runs: linearChain(4, { open: true }),
      current: () => 'run-04',
    });
    await page.goto(chainUrl('run-01'));
    await expect(card(page, 'run-04')).toBeVisible();
    await expect(page.getByTestId('run-ruler-now')).toBeVisible();

    const layout = async () => ({
      'run-01': await card(page, 'run-01').boundingBox(),
      'run-02': await card(page, 'run-02').boundingBox(),
      'run-03': await card(page, 'run-03').boundingBox(),
      'run-04': await card(page, 'run-04').boundingBox(),
      now: await page.getByTestId('run-ruler-now').boundingBox(),
      scrollLeft: await page
        .getByTestId('run-strip-scroller')
        .evaluate((scroller) => scroller.scrollLeft),
    });
    let before = await layout();
    await expect
      .poll(async () => {
        const settled = await layout();
        const unchanged = JSON.stringify(settled) === JSON.stringify(before);
        before = settled;
        return unchanged;
      })
      .toBe(true);

    const nameBefore = await card(page, 'run-04').getAttribute('aria-label');

    await page.clock.runFor(5000);

    await expect(card(page, 'run-04')).not.toHaveAccessibleName(
      nameBefore ?? '',
    );
    expect(await layout()).toEqual(before);
  });

  test('widens the live Run card each time its duration doubles', async ({
    page,
    isMobile,
  }) => {
    // eslint-disable-next-line playwright/no-skipped-test
    test.skip(isMobile, 'Every card is at the minimum width on a phone');
    await page.clock.install({ time: new Date('2024-01-01T03:00:17.000Z') });
    await mockChain(page, {
      runs: linearChain(4, { open: true }),
      current: () => 'run-04',
    });
    await page.goto(chainUrl('run-01'));
    await expect(card(page, 'run-04')).toBeVisible();

    const liveWidth = async () =>
      (await cardActions(page, 'run-04').boundingBox())?.width ?? 0;
    let before = await liveWidth();
    await expect
      .poll(async () => {
        const settled = await liveWidth();
        const unchanged = settled === before;
        before = settled;
        return unchanged;
      })
      .toBe(true);

    await page.clock.runFor(16_000);

    await expect.poll(liveWidth).toBeGreaterThan(before);
  });

  test('holds scrolled-away cards still while the live Run grows', async ({
    page,
    isMobile,
  }) => {
    // eslint-disable-next-line playwright/no-skipped-test
    test.skip(isMobile, 'Every card is at the minimum width on a phone');
    await page.clock.install({ time: new Date('2024-01-01T07:00:17.000Z') });
    await mockChain(page, {
      runs: linearChain(8, { open: true }),
      current: () => 'run-08',
    });
    await page.goto(chainUrl('run-01'));
    await expect(strip(page)).toHaveAccessibleName('Runs, 8 loaded');
    await expect(page.getByTestId('run-card-loading-older')).toHaveCount(0);

    await page
      .getByTestId('run-strip-scroller')
      .evaluate((scroller) => scroller.scrollTo({ left: 0 }));
    const visibleCards = async () => ({
      'run-01': await cardActions(page, 'run-01').boundingBox(),
      'run-02': await cardActions(page, 'run-02').boundingBox(),
      'run-05': await cardActions(page, 'run-05').boundingBox(),
    });
    const liveWidth = async () =>
      (await cardActions(page, 'run-08').boundingBox())?.width ?? 0;
    let before = await visibleCards();
    await expect
      .poll(async () => {
        const settled = await visibleCards();
        const unchanged = JSON.stringify(settled) === JSON.stringify(before);
        before = settled;
        return unchanged;
      })
      .toBe(true);
    const liveWidthBefore = await liveWidth();

    await page.clock.runFor(16_000);

    await expect.poll(liveWidth).toBeGreaterThan(liveWidthBefore);
    expect(await visibleCards()).toEqual(before);
  });

  const handOffChain = () => {
    const handOff = deferred();
    const runs = linearChain(8);
    runs[7] = {
      ...runs[7],
      successorRunId: 'run-09',
      closeTime: undefined,
      open: true,
      release: handOff.promise,
    };
    runs.push({
      runId: 'run-09',
      firstRunId: 'run-01',
      predecessorRunId: 'run-08',
      activity: 'Work9',
      startTime: '2024-01-01T08:00:00.000Z',
      open: true,
    });
    return { runs, handOff };
  };

  const scrollerPosition = (page: Page) =>
    page.getByTestId('run-strip-scroller').evaluate((scroller) => ({
      scrollLeft: scroller.scrollLeft,
      atEnd:
        scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 2,
    }));

  test('stays at the live end through a hand-off', async ({ page }) => {
    const { runs, handOff } = handOffChain();
    await mockChain(page, { runs, current: () => 'run-08' });
    await page.goto(chainUrl('run-01'));
    await expect(card(page, 'run-08')).toBeVisible();
    await expect
      .poll(async () => (await scrollerPosition(page)).atEnd)
      .toBe(true);

    handOff.resolve();

    await expectSelected(card(page, 'run-09'));
    await expect
      .poll(async () => (await scrollerPosition(page)).atEnd)
      .toBe(true);
    await expect(card(page, 'run-09')).toBeInViewport({ ratio: 1 });
  });

  test('leaves the strip where the user scrolled it during a hand-off', async ({
    page,
  }) => {
    const { runs, handOff } = handOffChain();
    await mockChain(page, { runs, current: () => 'run-08' });
    await page.goto(chainUrl('run-01'));
    await expect(card(page, 'run-08')).toBeVisible();
    await expect
      .poll(async () => (await scrollerPosition(page)).atEnd)
      .toBe(true);

    await page
      .getByTestId('run-strip-scroller')
      .evaluate((scroller) => scroller.scrollTo({ left: 0 }));
    await expect
      .poll(async () => (await scrollerPosition(page)).scrollLeft)
      .toBe(0);

    handOff.resolve();

    await expect(card(page, 'run-09')).toHaveCount(1);
    expect((await scrollerPosition(page)).scrollLeft).toBe(0);
  });
});
