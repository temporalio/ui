import { expect, test } from '@playwright/test';

import {
  mockEventHistoryApi,
  mockWorkflowApis,
} from '../test-utilities/mock-apis';
import { mockWorkflow } from '../test-utilities/mocks/workflow';

const execution = mockWorkflow.workflowExecutionInfo.execution;
const workflowUrl = `/namespaces/default/workflows/${execution.workflowId}/${execution.runId}/history`;

test.beforeEach(async ({ page }) => {
  await mockWorkflowApis(page);
  await page.goto(workflowUrl);
});

test('the chevron expands Input and Result together and the preference persists', async ({
  page,
}) => {
  const container = page.getByTestId('input-and-result');
  const expandInput = container.getByRole('button', {
    name: 'Expand Input',
    exact: true,
  });
  const expandResult = container.getByRole('button', {
    name: 'Expand Result',
    exact: true,
  });
  const expandedInput = page.getByTestId('expanded-payload').first();
  const expandedResult = page.getByTestId('expanded-payload').last();

  await expandInput.hover();
  await expect(expandedInput).toBeHidden();

  await expandInput.click();
  await expect(expandInput).toHaveAttribute('aria-expanded', 'true');
  await expect(expandResult).toHaveAttribute('aria-expanded', 'true');
  await expect(expandedInput.locator('.cm-content')).toHaveText('1');
  await expect(expandedResult).toContainText(
    'Results will appear upon completion.',
  );

  await page.reload();
  await expect(expandedInput.locator('.cm-content')).toHaveText('1');
  await expect(expandedResult).toBeVisible();

  await expandResult.click();
  await expect(expandedInput).toBeHidden();
  await expect(expandedResult).toBeHidden();

  await page.reload();
  await expect(container.locator('code').first()).toHaveText('1');
  await expect(expandedInput).toBeHidden();
  await expect(expandInput).toHaveAttribute('aria-expanded', 'false');
});

test('the expanded payload keeps copying working', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page
    .getByTestId('input-and-result')
    .getByRole('button', { name: 'Expand Input', exact: true })
    .click();
  const expandedInput = page.getByTestId('expanded-payload').first();
  await expandedInput
    .getByRole('button', { name: 'Click to copy content' })
    .click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('1');
});

test('click expands the pending result and Escape restores focus', async ({
  page,
}) => {
  const result = page
    .getByTestId('input-and-result')
    .getByRole('button', { name: 'Maximize Result', exact: true });
  const preview = page.getByRole('dialog', { name: 'Result', exact: true });
  await result.click();
  await expect(preview).toContainText('Results will appear upon completion.');
  await expect(preview).toHaveJSProperty('tagName', 'DIALOG');
  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();
  await expect(result).toBeFocused();
});

test('large payloads can be expanded and restored', async ({
  page,
}, testInfo) => {
  const payload = Array.from({ length: 50 }, (_, index) => ({
    step: index,
    message: 'Workflow payload preview',
  }));
  await mockEventHistoryApi(page, {
    history: {
      events: [
        {
          eventId: '1',
          eventType: 'WorkflowExecutionStarted',
          eventTime: '2022-04-28T05:30:19.427247101Z',
          workflowExecutionStartedEventAttributes: {
            input: {
              payloads: [
                {
                  metadata: { encoding: 'anNvbi9wbGFpbg==' },
                  data: Buffer.from(JSON.stringify(payload)).toString('base64'),
                },
              ],
            },
          },
        },
      ],
    },
  });
  await page.reload();
  await expect(page.getByTestId('input-and-result')).toContainText(
    'Workflow payload preview',
  );
  await page.screenshot({
    path: testInfo.outputPath('inline-preview.png'),
    animations: 'disabled',
  });
  await page
    .getByTestId('input-and-result')
    .getByRole('button', { name: 'Expand Input', exact: true })
    .click();
  const expandedInput = page.getByTestId('expanded-payload').first();
  await expect(expandedInput.locator('.cm-content')).toContainText(
    'Workflow payload preview',
  );
  await page.screenshot({
    path: testInfo.outputPath('expanded-inline.png'),
    animations: 'disabled',
  });
  await expect(
    expandedInput.getByRole('button', { name: 'Maximize', exact: true }),
  ).toHaveCount(0);
  const preview = page.getByRole('dialog', { name: 'Input', exact: true });
  const expand = page
    .getByTestId('input-and-result')
    .getByRole('button', { name: 'Maximize Input', exact: true });
  await expand.click();
  await expect(preview).toHaveJSProperty('tagName', 'DIALOG');
  await expect(preview.locator('.cm-content')).toContainText(
    'Workflow payload preview',
  );
  await page.screenshot({
    path: testInfo.outputPath('expanded-payload.png'),
    animations: 'disabled',
  });
  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();
  await expect(expand).toBeFocused();
});

test('the inline arrow opens the full view directly and the close button restores focus', async ({
  page,
}) => {
  const input = page
    .getByTestId('input-and-result')
    .getByRole('button', { name: 'Maximize Input', exact: true });
  await input.hover();
  await expect(
    page.getByRole('dialog', { name: 'Input', exact: true }),
  ).toBeHidden();
  await input.click();
  const expanded = page.getByRole('dialog', { name: 'Input', exact: true });
  await expect(expanded).toHaveJSProperty('tagName', 'DIALOG');
  await expect(expanded.locator('.cm-content')).toHaveText('1');
  await expanded.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(expanded).toBeHidden();
  await expect(input).toBeFocused();
});
