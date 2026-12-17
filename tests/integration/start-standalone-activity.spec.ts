import { expect, test } from '@playwright/test';

import { StartStandaloneActivityPage } from '~/pages/start-standalone-activity';
import {
  mockClusterApi,
  mockGlobalApis,
  mockNamespaceApi,
  mockNamespaceWithoutStandaloneActivityStartDelay,
  mockSearchAttributesApi,
  mockSettingsApi,
  mockTaskQueuesApi,
} from '~/test-utilities/mock-apis';
import { mockNamespaceWithStandaloneActivityHandoff } from '~/test-utilities/mocks/namespace';

const activity = {
  activityId: 'abc-123',
  activityType: 'greet',
  taskQueue: 'default',
};
const isStartActivityEndpoint = (url: URL) =>
  url.pathname === '/api/v1/namespaces/default/activities/abc-123';
const timeoutHint =
  'Set either Start to Close Timeout or Schedule to Close Timeout';
const handoffException =
  'or set both Start to Async Handoff Timeout and Handoff to Close Timeout in More options.';

const submitActivity = async (start: StartStandaloneActivityPage) => {
  await start.page.route(isStartActivityEndpoint, (route) =>
    route.fulfill({ json: { runId: 'new-run', started: true } }),
  );
  const request = start.page.waitForRequest(
    (request) =>
      isStartActivityEndpoint(new URL(request.url())) &&
      request.method() === 'POST',
  );
  await start.submitButton.click();
  return (await request).postDataJSON();
};

test.describe('Start a Standalone Activity', () => {
  test.beforeEach(async ({ page }) => {
    await mockGlobalApis(page);
    await mockNamespaceApi(page);
    await mockSettingsApi(page);
    await mockSearchAttributesApi(page);
    await mockTaskQueuesApi(page);
    await mockClusterApi(page, { serverVersion: '1.30.0' });
  });

  test('Allows select form fields to be pre-filled via URL Search Parameters', async ({
    page,
  }) => {
    const startStandaloneActivityPage = new StartStandaloneActivityPage(page);

    await startStandaloneActivityPage.goto({
      activityId: 'abc-123',
      activityType: 'greet',
      taskQueue: 'default',
      startToCloseTimeout: '1',
      scheduleToCloseTimeout: '10',
    });

    await expect(startStandaloneActivityPage.activityIdInput).toHaveValue(
      'abc-123',
    );
    await expect(startStandaloneActivityPage.activityTypeInput).toHaveValue(
      'greet',
    );
    await expect(startStandaloneActivityPage.taskQueueInput).toHaveValue(
      'default',
    );
    await expect(
      startStandaloneActivityPage.startToCloseTimeoutInput,
    ).toHaveValue('1');
    await expect(
      startStandaloneActivityPage.scheduleToCloseTimeoutInput,
    ).toHaveValue('10');
  });

  test('Displays errors when select form fields are incomplete', async ({
    page,
  }) => {
    const startStandaloneActivityPage = new StartStandaloneActivityPage(page);
    await startStandaloneActivityPage.goto();

    await startStandaloneActivityPage.submitButton.click();

    await expect(
      startStandaloneActivityPage.activityIdInputError,
    ).toBeVisible();
    await expect(
      startStandaloneActivityPage.activityTypeInputError,
    ).toBeVisible();
    await expect(startStandaloneActivityPage.taskQueueInputError).toBeVisible();
    await expect(startStandaloneActivityPage.timeoutError).toBeVisible();
  });

  test('Allows expanding more options', async ({ page }) => {
    const startStandaloneActivityPage = new StartStandaloneActivityPage(page);
    await startStandaloneActivityPage.goto();

    await expect(startStandaloneActivityPage.moreOptionsButton).toBeVisible();
    await expect(
      startStandaloneActivityPage.addSearchAttributesCard,
    ).toBeHidden();
    await expect(startStandaloneActivityPage.addMetadataCard).toBeHidden();

    await startStandaloneActivityPage.moreOptionsButton.click();
    await expect(
      startStandaloneActivityPage.addSearchAttributesCard,
    ).toBeVisible();
    await expect(startStandaloneActivityPage.addMetadataCard).toBeVisible();
  });

  test('fits the timeout control and shows its description above the field', async ({
    page,
  }) => {
    await new StartStandaloneActivityPage(page).goto();
    const hint = page.getByText(
      'Maximum time a task can wait for a worker. Defaults to Schedule to Close Timeout.',
      { exact: true },
    );
    const timeout = page.getByRole('spinbutton', {
      name: 'Schedule to Start Timeout',
    });
    const hintBox = await hint.boundingBox();
    const controlBox = await timeout.locator('..').boundingBox();
    expect(hintBox!.y + hintBox!.height).toBeLessThan(controlBox!.y);
    expect(hintBox!.width).toBeGreaterThanOrEqual(controlBox!.width);

    const unitBox = await page
      .locator('#scheduleToStartTimeout-unit-select')
      .boundingBox();
    expect(unitBox!.x + unitBox!.width).toBeLessThanOrEqual(
      controlBox!.x + controlBox!.width,
    );
  });

  test('shows the timeout error when Start to Close Timeout is zero', async ({
    page,
  }) => {
    const startStandaloneActivityPage = new StartStandaloneActivityPage(page);
    await startStandaloneActivityPage.goto();

    await startStandaloneActivityPage.activityIdInput.fill('abc-123');
    await startStandaloneActivityPage.activityTypeInput.fill('greet');
    await startStandaloneActivityPage.taskQueueInput.fill('default');
    await startStandaloneActivityPage.startToCloseTimeoutInput.fill('0');

    await startStandaloneActivityPage.submitButton.click();

    await expect(startStandaloneActivityPage.timeoutError).toBeVisible();
  });

  test('shows the timeout error after a value is added and then removed from Start to Close Timeout', async ({
    page,
  }) => {
    const startStandaloneActivityPage = new StartStandaloneActivityPage(page);
    await startStandaloneActivityPage.goto();

    await startStandaloneActivityPage.activityIdInput.fill('abc-123');
    await startStandaloneActivityPage.activityTypeInput.fill('greet');
    await startStandaloneActivityPage.taskQueueInput.fill('default');

    await startStandaloneActivityPage.startToCloseTimeoutInput.fill('30');
    await expect(startStandaloneActivityPage.timeoutError).toBeHidden();

    await startStandaloneActivityPage.startToCloseTimeoutInput.fill('');
    await startStandaloneActivityPage.submitButton.click();

    await expect(startStandaloneActivityPage.timeoutError).toBeVisible();
  });

  test('shows the Start Delay input when the namespace supports standalone activity start delay', async ({
    page,
  }) => {
    const startStandaloneActivityPage = new StartStandaloneActivityPage(page);
    await startStandaloneActivityPage.goto();

    await expect(startStandaloneActivityPage.startDelayInput).toBeVisible();
  });

  test('hides the Start Delay input when the namespace does not support standalone activity start delay', async ({
    page,
  }) => {
    await mockNamespaceWithoutStandaloneActivityStartDelay(page);

    const startStandaloneActivityPage = new StartStandaloneActivityPage(page);
    await startStandaloneActivityPage.goto();

    await expect(
      startStandaloneActivityPage.startToCloseTimeoutInput,
    ).toBeVisible();
    await expect(startStandaloneActivityPage.startDelayInput).toBeHidden();
  });

  test('hides and omits handoff configuration without the namespace capability', async ({
    page,
  }) => {
    const start = new StartStandaloneActivityPage(page);
    await start.goto({ ...activity, startToCloseTimeout: '30s' });
    await start.moreOptionsButton.click();
    await expect(
      page.getByRole('group', { name: 'Async Handoff Configuration' }),
    ).toBeHidden();
    await expect(page.getByText(`${timeoutHint}.`)).toBeVisible();
    await expect(page.getByText(handoffException)).toBeHidden();

    expect(await submitActivity(start)).not.toHaveProperty('handoffOptions');
  });

  test('omits handoff configuration when the visible retry defaults are cleared', async ({
    page,
  }) => {
    await mockNamespaceWithStandaloneActivityHandoff(page);
    const start = new StartStandaloneActivityPage(page);
    await start.goto({ ...activity, startToCloseTimeout: '30s' });

    const handoff = page.getByRole('group', {
      name: 'Async Handoff Configuration',
    });
    await expect(handoff).toBeHidden();
    await expect(
      page.getByText(`${timeoutHint}, ${handoffException}`),
    ).toBeVisible();
    const handoffLink = page.getByRole('link', {
      name: 'More options',
    });
    await handoffLink.press('Enter');
    await expect(page).toHaveURL(/#async-handoff-configuration$/);
    await expect(
      handoff.getByRole('heading', {
        name: 'Async Handoff Configuration',
      }),
    ).toBeFocused();
    await expect(
      page.getByRole('heading', { level: 5 }).filter({
        hasText: /^(Activity ID Policies|Async Handoff Configuration)$/,
      }),
    ).toHaveText(['Activity ID Policies', 'Async Handoff Configuration']);
    const policy = page.getByRole('group', { name: 'Handoff Retry Policy' });
    await policy.getByRole('spinbutton', { name: 'Maximum Attempts' }).clear();
    await policy
      .getByRole('spinbutton', { name: 'Backoff Coefficient' })
      .clear();
    expect(await submitActivity(start)).not.toHaveProperty('handoffOptions');
  });

  test('starts with both handoff phase timeouts in place of an overall timeout', async ({
    page,
  }) => {
    await mockNamespaceWithStandaloneActivityHandoff(page);
    const start = new StartStandaloneActivityPage(page);
    await start.goto(activity);
    await start.moreOptionsButton.click();

    const startToHandoff = page.getByRole('spinbutton', {
      name: 'Start to Async Handoff Timeout',
    });
    const handoffToClose = page.getByRole('spinbutton', {
      name: 'Handoff to Close Timeout',
    });
    await startToHandoff.fill('5');
    await startToHandoff.blur();
    await expect(handoffToClose).toHaveAttribute('aria-invalid', 'true');
    await expect(start.timeoutError).toBeHidden();

    await start.moreOptionsButton.click();
    await expect(handoffToClose).toBeHidden();
    await start.submitButton.click();
    await expect(handoffToClose).toBeVisible();
    await expect(handoffToClose).toHaveAttribute('aria-invalid', 'true');

    await handoffToClose.fill('20');
    const body = await submitActivity(start);
    expect(body.handoffOptions).toEqual({
      startToHandoffTimeout: '5s',
      handoffToCloseTimeout: '20s',
    });
    expect(body).not.toHaveProperty('startToCloseTimeout');
    expect(body).not.toHaveProperty('scheduleToCloseTimeout');
  });

  test('prefills and submits a source activity’s handoff configuration', async ({
    page,
  }) => {
    await mockNamespaceWithStandaloneActivityHandoff(page);
    const handoffOptions = {
      startToHandoffTimeout: '7s',
      handoffToCloseTimeout: '50s',
      heartbeatTimeout: '3s',
      retryPolicy: {
        initialInterval: '4s',
        maximumInterval: '20s',
        maximumAttempts: 4,
        backoffCoefficient: 1.5,
        nonRetryableErrorTypes: ['PermanentError'],
      },
    };
    await page.route(isStartActivityEndpoint, (route) =>
      route.fulfill({ json: { info: { handoffOptions } } }),
    );
    const start = new StartStandaloneActivityPage(page);
    await start.goto({ ...activity, runId: 'source-run' });

    const handoff = page.getByRole('group', {
      name: 'Async Handoff Configuration',
    });
    await expect(handoff).toBeVisible();
    await expect(
      handoff.getByRole('spinbutton', {
        name: 'Start to Async Handoff Timeout',
      }),
    ).toHaveValue('7');
    await expect(
      handoff.getByRole('spinbutton', { name: 'Handoff to Close Timeout' }),
    ).toHaveValue('50');
    await expect(
      handoff.getByRole('spinbutton', { name: 'Maximum Attempts' }),
    ).toHaveValue('4');
    expect((await submitActivity(start)).handoffOptions).toEqual(
      handoffOptions,
    );
  });

  test('sends independent retry policies and heartbeat timeouts with an overall timeout', async ({
    page,
  }) => {
    await mockNamespaceWithStandaloneActivityHandoff(page);
    const start = new StartStandaloneActivityPage(page);
    await start.goto({ ...activity, startToCloseTimeout: '30s' });
    await start.moreOptionsButton.click();

    await expect(
      page.getByRole('spinbutton', {
        name: 'Maximum Interval',
        exact: true,
        description: 'Leave blank or enter 0 to use the Namespace default.',
      }),
    ).toHaveCount(2);
    await expect(
      page.getByRole('spinbutton', {
        name: /^Maximum Attempts/,
        description: /leave blank or enter 0 to use the namespace default/i,
      }),
    ).toHaveCount(2);

    const handoff = page.getByRole('group', {
      name: 'Async Handoff Configuration',
    });
    await handoff
      .getByLabel('Handoff Heartbeat Timeout', { exact: true })
      .fill('5');
    await handoff
      .getByRole('spinbutton', { name: 'Maximum Attempts' })
      .fill('3');
    await handoff
      .getByRole('spinbutton', { name: 'Backoff Coefficient' })
      .clear();
    await page.locator('#heartbeatTimeout').fill('15');
    await page.locator('#maximum-attempts-input').fill('4');

    const body = await submitActivity(start);
    expect(body).toMatchObject({
      startToCloseTimeout: '30s',
      heartbeatTimeout: '15s',
      retryPolicy: { maximumAttempts: 4 },
    });
    expect(body.handoffOptions).toEqual({
      heartbeatTimeout: '5s',
      retryPolicy: {
        maximumAttempts: 3,
        backoffCoefficient: 2,
        initialInterval: '1s',
      },
    });
  });
});
