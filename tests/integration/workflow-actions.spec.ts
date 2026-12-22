import { expect, type Page, test } from '@playwright/test';

import { ResetReapplyExcludeType, ResetReapplyType } from '$src/lib/types';
import {
  mockClusterApi,
  mockEventHistoryApi,
  mockNamespaceWithPauseCapability,
  mockSettingsApi,
  mockWorkflowApis,
} from '~/test-utilities/mock-apis';
import { mockContinuedAsNewEventHistory } from '~/test-utilities/mocks/event-history';
import {
  mockCompletedWorkflow,
  mockRunningWorkflow,
  mockWorkflow,
  mockWorkflowResetApi,
  WORKFLOW_API,
  WORKFLOW_RESET_API,
  WORKFLOW_TERMINATE_API,
} from '~/test-utilities/mocks/workflow';

test.describe('Workflow Actions for a Completed Workflow', () => {
  const {
    workflowExecutionInfo: {
      execution: { workflowId, runId },
    },
  } = mockCompletedWorkflow;

  const workflowUrl = `/namespaces/default/workflows/${workflowId}/${runId}/history`;

  test.describe('Workflow Reset for server version <1.24', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(workflowUrl);

      await mockWorkflowApis(page, mockCompletedWorkflow);
      await mockWorkflowResetApi(page);
    });

    test('is disabled when global write actions are disabled via Settings API', async ({
      page,
    }) => {
      await mockSettingsApi(page, { DisableWriteActions: true });

      await expect(
        page.getByRole('button', { name: 'More Actions' }),
      ).toBeDisabled();
    });

    test('is disabled when reset is disabled via Settings API', async ({
      page,
    }) => {
      await mockSettingsApi(page, { WorkflowResetDisabled: true });

      await expect(
        page.getByRole('button', { name: 'More Actions' }),
      ).toBeEnabled();

      await expect(page.getByRole('button', { name: 'Reset' })).toBeDisabled();
    });

    test('allows reapplying signals after the reset point', async ({
      page,
    }) => {
      const requestPromise = page.waitForRequest(WORKFLOW_RESET_API);

      await expect(
        page.getByRole('button', { name: 'More Actions' }),
      ).toBeEnabled();

      await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();

      await page.getByRole('button', { name: 'Reset' }).click();

      await page
        .getByTestId('workflow-reset-event-id-select-button')
        .locator('visible=true')
        .click();
      await page
        .locator('#reset-event-id-select')
        .locator('[role="option"]')
        .locator('visible=true')
        .first()
        .click();

      await page
        .getByTestId('reset-confirmation-modal')
        .locator('visible=true')
        .getByTestId('confirm-modal-button')
        .click();

      const request = await requestPromise;
      const body = request.postDataJSON();

      expect(body.resetReapplyType).toBe(
        ResetReapplyType.RESET_REAPPLY_TYPE_SIGNAL,
      );
    });

    test('allows NOT reapplying signals after the reset point', async ({
      page,
    }) => {
      const requestPromise = page.waitForRequest(WORKFLOW_RESET_API);

      await expect(
        page.getByRole('button', { name: 'More Actions' }),
      ).toBeEnabled();

      await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();

      await page.getByRole('button', { name: 'Reset' }).click();

      await page
        .getByTestId('workflow-reset-event-id-select-button')
        .locator('visible=true')
        .click();

      await page
        .locator('#reset-event-id-select')
        .locator('[role="option"]')
        .locator('visible=true')
        .first()
        .click();

      // this checkbox is defaulted to checked, so click it to uncheck it
      await page
        .getByTestId('reset-include-signals-checkbox')
        .locator('visible=true')
        .click();

      await page
        .getByTestId('reset-confirmation-modal')
        .locator('visible=true')
        .getByTestId('confirm-modal-button')
        .click();

      const request = await requestPromise;
      const body = request.postDataJSON();

      expect(body.resetReapplyType).toBe(
        ResetReapplyType.RESET_REAPPLY_TYPE_NONE,
      );
    });
  });

  test.describe('Workflow Reset for server version >=1.24', () => {
    test.beforeEach(async ({ page }) => {
      await mockWorkflowApis(page, mockCompletedWorkflow);
      await mockClusterApi(page, { serverVersion: '1.24.0' });
      await mockWorkflowResetApi(page);
      await page.goto(workflowUrl);
    });

    test('Allows reapplying Signals and Updates after the reset point', async ({
      page,
    }) => {
      const requestPromise = page.waitForRequest(WORKFLOW_RESET_API);

      await expect(
        page.getByRole('button', { name: 'More Actions' }),
      ).toBeEnabled();

      await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();

      await page.getByRole('button', { name: 'Reset' }).click();

      await page
        .getByTestId('workflow-reset-event-id-select-button')
        .locator('visible=true')
        .click();

      await page
        .locator('#reset-event-id-select')
        .locator('[role="option"]')
        .locator('visible=true')
        .first()
        .click();

      await page
        .getByTestId('reset-confirmation-modal')
        .locator('visible=true')
        .getByTestId('confirm-modal-button')
        .click();

      const request = await requestPromise;
      const body = request.postDataJSON();

      expect(body.resetReapplyExcludeTypes).toStrictEqual([
        ResetReapplyExcludeType.RESET_REAPPLY_EXCLUDE_TYPE_UNSPECIFIED,
      ]);

      expect(body.resetReapplyType).toBe(3);
    });

    test('Allows excluding Signals after the reset point', async ({ page }) => {
      const requestPromise = page.waitForRequest(WORKFLOW_RESET_API);

      await expect(
        page.getByRole('button', { name: 'More Actions' }),
      ).toBeEnabled();

      await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();

      await page.getByRole('button', { name: 'Reset' }).click();

      await page
        .getByTestId('workflow-reset-event-id-select-button')
        .locator('visible=true')
        .click();

      await page
        .locator('#reset-event-id-select')
        .locator('[role="option"]')
        .locator('visible=true')
        .first()
        .click();

      await page
        .getByTestId('reset-exclude-signals-checkbox')
        .locator('visible=true')
        .click();

      await page
        .getByTestId('reset-confirmation-modal')
        .locator('visible=true')
        .getByTestId('confirm-modal-button')
        .click();

      const request = await requestPromise;
      const body = request.postDataJSON();

      expect(body.resetReapplyExcludeTypes).toStrictEqual([
        ResetReapplyExcludeType.RESET_REAPPLY_EXCLUDE_TYPE_SIGNAL,
      ]);

      expect(body.resetReapplyType).toBe(3);
    });

    test('Allows excluding Updates after the reset point', async ({ page }) => {
      const requestPromise = page.waitForRequest(WORKFLOW_RESET_API);

      await expect(
        page.getByRole('button', { name: 'More Actions' }),
      ).toBeEnabled();

      await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();

      await page.getByRole('button', { name: 'Reset' }).click();

      await page
        .getByTestId('workflow-reset-event-id-select-button')
        .locator('visible=true')
        .click();
      await page
        .locator('#reset-event-id-select')
        .locator('[role="option"]')
        .locator('visible=true')
        .first()
        .click();

      await page
        .getByTestId('reset-exclude-updates-checkbox')
        .locator('visible=true')
        .click();

      await page
        .getByTestId('reset-confirmation-modal')
        .locator('visible=true')
        .getByTestId('confirm-modal-button')
        .click();

      const request = await requestPromise;
      const body = request.postDataJSON();

      expect(body.resetReapplyExcludeTypes).toStrictEqual([
        ResetReapplyExcludeType.RESET_REAPPLY_EXCLUDE_TYPE_UPDATE,
      ]);

      expect(body.resetReapplyType).toBe(3);
    });
  });

  test.describe('Workflow Terminate', () => {
    test.beforeEach(async ({ page }) => {
      await mockWorkflowApis(page, mockCompletedWorkflow);
      await mockEventHistoryApi(page, mockContinuedAsNewEventHistory);
      await mockClusterApi(page, { serverVersion: '1.24.0' });
      await page.route(WORKFLOW_API, (route) => {
        const url = new URL(route.request().url());
        if (url.searchParams.has('execution.runId')) {
          return route.fallback();
        }
        return route.fulfill({
          json: {
            ...mockCompletedWorkflow,
            workflowExecutionInfo: {
              ...mockCompletedWorkflow.workflowExecutionInfo,
              execution: { workflowId, runId: 'latest-run' },
            },
          },
        });
      });
      await page.goto(workflowUrl);
    });

    test('Allows terminating latest run if next execution exists', async ({
      page,
    }) => {
      const requestPromise = page.waitForRequest(WORKFLOW_TERMINATE_API);

      await expect(
        page.getByRole('button', { name: 'More Actions' }),
      ).toBeEnabled();

      await expect(page.getByText('Latest Execution')).toBeVisible();

      await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();

      await page.getByRole('button', { name: 'More Actions' }).click();

      await page
        .getByTestId('terminate-button')
        .locator('visible=true')
        .click();

      await page
        .getByTestId('terminate-confirmation-modal')
        .locator('visible=true')
        .getByTestId('confirm-modal-button')
        .click();

      await requestPromise;
    });

    test('Does not allow terminating if no latest run exists', async ({
      page,
    }) => {
      await mockEventHistoryApi(page);

      await expect(
        page.getByRole('button', { name: 'More Actions' }),
      ).toBeEnabled();

      await expect(page.getByText('Latest Execution')).toBeHidden();

      await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();

      await page.getByRole('button', { name: 'More Actions' }).click();

      await expect(page.getByTestId('terminate-button')).toBeHidden();
    });
  });

  test.describe('Modal dismissal', () => {
    test.beforeEach(async ({ page }) => {
      await mockWorkflowApis(page, mockCompletedWorkflow);
      await mockClusterApi(page, { serverVersion: '1.24.0' });
      await mockWorkflowResetApi(page);
      await page.goto(workflowUrl);
    });

    const openResetModal = (page: Page) =>
      page.getByRole('button', { name: 'Reset' }).click();

    const visibleResetModal = (page: Page) =>
      page.getByTestId('reset-confirmation-modal').locator('visible=true');

    test('reopens after being dismissed with Escape', async ({ page }) => {
      await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();

      await openResetModal(page);
      await expect(visibleResetModal(page)).toHaveCount(1);

      await page.keyboard.press('Escape');
      await expect(visibleResetModal(page)).toHaveCount(0);

      await openResetModal(page);
      await expect(visibleResetModal(page)).toHaveCount(1);
    });

    test('reopens after being dismissed with the cancel button', async ({
      page,
    }) => {
      await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();

      await openResetModal(page);
      await expect(visibleResetModal(page)).toHaveCount(1);

      await visibleResetModal(page).getByTestId('cancel-modal-button').click();
      await expect(visibleResetModal(page)).toHaveCount(0);

      await openResetModal(page);
      await expect(visibleResetModal(page)).toHaveCount(1);
    });
  });
});

test.describe('Workflow actions for a Running Workflow', () => {
  test.beforeEach(async ({ page }) => {
    const {
      workflowExecutionInfo: {
        execution: { workflowId, runId },
      },
    } = mockWorkflow;

    const workflowUrl = `/namespaces/default/workflows/${workflowId}/${runId}`;

    await page.goto(workflowUrl);
    await mockWorkflowApis(page);
    await mockWorkflowResetApi(page);
  });

  test('All actions are disabled when global write actions are disabled via Settings API', async ({
    page,
  }) => {
    await mockSettingsApi(page, { DisableWriteActions: true });

    await expect(
      page.getByRole('button', { name: 'More Actions' }),
    ).toBeDisabled();

    await expect(
      page.getByRole('button', { name: 'Request Cancellation' }),
    ).toBeDisabled();
  });

  test.describe('Workflow Cancel', () => {
    test('is disabled when cancel is disabled via Settings API', async ({
      page,
    }) => {
      await mockSettingsApi(page, { WorkflowCancelDisabled: true });

      await expect(
        page.getByRole('button', { name: 'Request Cancellation' }),
      ).toBeDisabled();

      await page.getByRole('button', { name: 'More Actions' }).click();

      await expect(
        page.getByRole('menuitem', { name: 'Send a Signal' }),
      ).toBeEnabled();

      await expect(
        page.getByRole('menuitem', { name: 'Terminate' }),
      ).toBeEnabled();

      await expect(page.getByRole('menuitem', { name: 'Reset' })).toBeEnabled();
    });
  });

  test.describe('Workflow Terminate', () => {
    test('is disabled when teminate is disabled via Settings API', async ({
      page,
    }) => {
      await mockSettingsApi(page, { WorkflowTerminateDisabled: true });

      await expect(
        page.getByRole('button', { name: 'Request Cancellation' }),
      ).toBeEnabled();

      await page.getByRole('button', { name: 'More Actions' }).click();

      await expect(
        page.getByRole('menuitem', { name: 'Send a Signal' }),
      ).toBeEnabled();

      await expect(
        page.getByTestId('terminate-button').first(),
      ).toHaveAttribute('aria-disabled', 'true');

      await expect(page.getByRole('menuitem', { name: 'Reset' })).toBeEnabled();
    });
  });

  test.describe('Workflow Signal', () => {
    test('is disabled when signal is disabled via Settings API', async ({
      page,
    }) => {
      await mockSettingsApi(page, { WorkflowSignalDisabled: true });

      await expect(
        page.getByRole('button', { name: 'Request Cancellation' }),
      ).toBeEnabled();

      await page.getByRole('button', { name: 'More Actions' }).click();

      await expect(page.getByTestId('signal-button').first()).toHaveAttribute(
        'aria-disabled',
        'true',
      );

      await expect(
        page.getByRole('menuitem', { name: 'Terminate' }),
      ).toBeEnabled();

      await expect(page.getByRole('menuitem', { name: 'Reset' })).toBeEnabled();
    });
  });
});

test.describe('Workflow Actions dialogs', () => {
  const {
    workflowExecutionInfo: {
      execution: { workflowId, runId },
    },
  } = mockRunningWorkflow;

  for (const viewport of [
    { width: 1920, height: 960 },
    { width: 1024, height: 960 },
  ]) {
    test(`are mounted once at ${viewport.width}px wide`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockWorkflowApis(page, mockRunningWorkflow);
      await mockNamespaceWithPauseCapability(page);
      await page.goto(
        `/namespaces/default/workflows/${workflowId}/${runId}/history`,
      );

      await expect(
        page.getByRole('button', { name: 'More Actions' }),
      ).toBeEnabled();

      for (const id of [
        'workflow-pause-confirmation-modal',
        'reset-confirmation-modal',
        'signal-confirmation-modal',
        'update-confirmation-modal',
        'cancel-confirmation-modal',
        'terminate-confirmation-modal',
      ]) {
        await expect(page.locator(`#${id}`)).toHaveCount(1);
      }
    });
  }
});
