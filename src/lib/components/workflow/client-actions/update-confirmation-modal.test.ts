import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '$lib/test-utilities/jsdom-browser-apis';

import { updateWorkflow } from '$lib/services/workflow-service';
import type { WorkflowExecution } from '$lib/types/workflows';

import UpdateConfirmationModal from './update-confirmation-modal.svelte';

vi.mock('$lib/services/workflow-service', () => ({
  updateWorkflow: vi.fn(),
}));

const submitUpdate = async () => {
  const { container } = render(UpdateConfirmationModal, {
    open: true,
    namespace: 'default',
    workflow: { id: 'workflow-id' } as WorkflowExecution,
  });
  const dialog = container.querySelector('dialog')!;

  await fireEvent.input(container.querySelector('#update-name')!, {
    target: { value: 'my-update' },
  });
  await fireEvent.click(screen.getByTestId('confirm-modal-button'));

  return dialog;
};

describe('UpdateConfirmationModal', () => {
  beforeEach(() => {
    vi.mocked(updateWorkflow).mockReset();
  });

  it('keeps the dialog open and shows the result of a successful Update', async () => {
    vi.mocked(updateWorkflow).mockResolvedValue({
      outcome: {
        success: {
          payloads: [
            {
              metadata: { encoding: btoa('json/plain') },
              data: btoa('"update-result-value"'),
            },
          ],
        },
      },
    } as unknown as Awaited<ReturnType<typeof updateWorkflow>>);

    const dialog = await submitUpdate();

    await waitFor(() =>
      expect(screen.getByLabelText('Update Result').textContent).toContain(
        'update-result-value',
      ),
    );
    expect(dialog.open).toBe(true);
  });

  it.each([
    ['no outcome', {}],
    ['no payloads', { outcome: { success: { payloads: [] } } }],
  ])(
    'closes the dialog when a successful Update has %s',
    async (_, response) => {
      vi.mocked(updateWorkflow).mockResolvedValue(response);

      const dialog = await submitUpdate();

      await waitFor(() => expect(dialog.open).toBe(false));
    },
  );
});
