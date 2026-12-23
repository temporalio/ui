import { expect, type Page, test } from '@playwright/test';

import { StartStandaloneActivityPage } from '~/pages/start-standalone-activity';
import {
  heldTaskQueues,
  nextFrames,
  slowQueueAborted,
} from '~/test-utilities/held-task-queues';
import {
  mockClusterApi,
  mockGlobalApis,
  mockNamespaceApi,
  mockNamespaceWithoutStandaloneActivityStartDelay,
  mockSearchAttributesApi,
  mockSettingsApi,
  mockTaskQueuesApi,
} from '~/test-utilities/mock-apis';

const activityId = 'activity-with-id-policies';
const isStartActivity = (url: URL) =>
  url.pathname === `/api/v1/namespaces/default/activities/${activityId}`;

const openStartForm = async (page: Page) => {
  const form = new StartStandaloneActivityPage(page);
  await form.goto({
    activityId,
    activityType: 'greet',
    taskQueue: 'default',
    startToCloseTimeout: '30s',
  });
  return form;
};

const submitActivity = async (
  form: StartStandaloneActivityPage,
  started: boolean,
) => {
  await form.page.route(isStartActivity, (route) =>
    route.fulfill({ json: { runId: 'test-run', started } }),
  );
  const request = form.page.waitForRequest(
    (request) =>
      request.method() === 'POST' && isStartActivity(new URL(request.url())),
  );
  await form.submitButton.click();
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

  test('sends selected Activity ID policies and links to an existing run', async ({
    page,
  }) => {
    const form = await openStartForm(page);
    await form.moreOptionsButton.click();
    await page
      .getByTestId('start-standalone-activity-id-reuse-policy-select-button')
      .click();
    await page.getByRole('option', { name: 'RejectDuplicate' }).click();
    await page
      .getByTestId('start-standalone-activity-id-conflict-policy-select-button')
      .click();
    await page.getByRole('option', { name: 'UseExisting' }).click();

    expect(await submitActivity(form, false)).toMatchObject({
      idReusePolicy: 'ACTIVITY_ID_REUSE_POLICY_REJECT_DUPLICATE',
      idConflictPolicy: 'ACTIVITY_ID_CONFLICT_POLICY_USE_EXISTING',
    });
    await expect(
      page.getByRole('link', {
        name: 'Using the existing Activity execution.',
      }),
    ).toHaveAttribute(
      'href',
      `/namespaces/default/activities/${activityId}/test-run/details`,
    );
  });

  test('omits unset Activity ID policies so the server applies its defaults', async ({
    page,
  }) => {
    const form = await openStartForm(page);
    const body = await submitActivity(form, true);
    expect(body).not.toHaveProperty('idReusePolicy');
    expect(body).not.toHaveProperty('idConflictPolicy');
    await expect(
      page.getByRole('link', { name: 'Activity execution started.' }),
    ).toBeVisible();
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

  test('keeps the latest Task Queue result when an earlier check responds later', async ({
    page,
  }) => {
    const releaseSlowQueue = await heldTaskQueues(page);
    const startStandaloneActivityPage = new StartStandaloneActivityPage(page);
    await startStandaloneActivityPage.goto();

    const { taskQueueInput } = startStandaloneActivityPage;
    await taskQueueInput.fill('slow-queue');
    await taskQueueInput.blur();
    await taskQueueInput.fill('fast-queue');
    await taskQueueInput.blur();

    // The inactive box is an error alert, so match its title, not a role.
    const status = page.getByText(/^Task Queue is (active|inactive)$/);
    await expect(status).toHaveText('Task Queue is inactive');

    releaseSlowQueue();
    await nextFrames(page);
    await expect(status).toHaveText('Task Queue is inactive');
  });

  test('aborts the earlier Task Queue check when the Task Queue changes', async ({
    page,
  }) => {
    const releaseSlowQueue = await heldTaskQueues(page);
    const startStandaloneActivityPage = new StartStandaloneActivityPage(page);
    await startStandaloneActivityPage.goto();

    const { taskQueueInput } = startStandaloneActivityPage;
    await taskQueueInput.fill('slow-queue');
    await taskQueueInput.blur();
    const aborted = slowQueueAborted(page);
    await taskQueueInput.fill('fast-queue');
    await taskQueueInput.blur();

    const failed = await aborted;
    expect(failed.failure()?.errorText).toBeTruthy();
    releaseSlowQueue();
  });

  test('shows no Task Queue result after the field is emptied during a check', async ({
    page,
  }) => {
    const releaseSlowQueue = await heldTaskQueues(page);
    const startStandaloneActivityPage = new StartStandaloneActivityPage(page);
    await startStandaloneActivityPage.goto();

    const { taskQueueInput } = startStandaloneActivityPage;
    await taskQueueInput.fill('slow-queue');
    await taskQueueInput.blur();
    await taskQueueInput.fill('');
    await taskQueueInput.blur();

    releaseSlowQueue();
    await nextFrames(page);
    await expect(
      page.getByText(/^Task Queue is (active|inactive)$/),
    ).toHaveCount(0);
  });
});
