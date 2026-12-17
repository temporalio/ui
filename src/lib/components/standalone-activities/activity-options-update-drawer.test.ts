import type { SubmitFunction } from '@sveltejs/kit';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { page } from '$app/state';

import '$lib/test-utilities/jsdom-browser-apis';
import type { ActivityExecutionInfo } from '$lib/types/activity-execution';
import { requestFromAPI } from '$lib/utilities/request-from-api';

import ActivityOptionsUpdateDrawer from './activity-options-update-drawer.svelte';

vi.mock('$lib/utilities/core-context', () => ({
  getIdentity: () => 'operator',
}));

vi.mock('$lib/utilities/request-from-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('$lib/utilities/request-from-api')>()),
  requestFromAPI: vi.fn(),
}));

vi.mock('$app/forms', async (importOriginal) => ({
  ...(await importOriginal<typeof import('$app/forms')>()),
  enhance: (formElement: HTMLFormElement, submit: SubmitFunction) => {
    const handleSubmit = (event: SubmitEvent) => {
      event.preventDefault();
      void submit({
        formElement,
        action: new URL(formElement.action),
        formData: new FormData(formElement),
        controller: new AbortController(),
        submitter: event.submitter,
        cancel: vi.fn(),
      });
    };
    formElement.addEventListener('submit', handleSubmit);
    return {
      destroy: () => formElement.removeEventListener('submit', handleSubmit),
    };
  },
}));

const openDrawer = (
  canOptIn: boolean | undefined,
  overrides: Partial<ActivityExecutionInfo> = {},
) => {
  page.data.namespace = {
    namespaceInfo: { capabilities: { standaloneActivityHandoff: canOptIn } },
  };
  const activityExecutionInfo: ActivityExecutionInfo = {
    activityId: 'test-activity',
    runId: 'test-run',
    taskQueue: 'test-queue',
    status: 'ACTIVITY_EXECUTION_STATUS_RUNNING',
    stateTransitionCount: '1',
    currentRetryInterval: '0s',
    startToCloseTimeout: '60s',
    scheduleToCloseTimeout: '',
    scheduleToStartTimeout: '',
    heartbeatTimeout: '',
    searchAttributes: {},
    ...overrides,
  };
  render(ActivityOptionsUpdateDrawer, {
    props: { open: true, namespace: 'default', activityExecutionInfo },
  });
};

describe('standalone activity update drawer', () => {
  beforeEach(() => vi.mocked(requestFromAPI).mockClear());

  it('hides handoff configuration on unsupported namespaces', () => {
    openDrawer(false);
    expect(
      screen.queryByRole('group', { name: 'Async Handoff Configuration' }),
    ).toBeNull();
  });

  it.each([false, undefined])(
    'hides stored handoff options and can save other changes when the capability is %s',
    async (capability) => {
      openDrawer(capability, {
        startToCloseTimeout: '',
        handoffOptions: {
          startToHandoffTimeout: '5s',
          handoffToCloseTimeout: '30s',
        },
      });

      expect(
        screen.queryByRole('group', { name: 'Async Handoff Configuration' }),
      ).toBeNull();
      expect(screen.queryByLabelText('Handoff to Close Timeout')).toBeNull();
      expect(
        screen.queryByRole('group', { name: 'Handoff Retry Policy' }),
      ).toBeNull();

      await fireEvent.input(
        screen.getByLabelText('Task Queue Name', { exact: false }),
        { target: { value: 'new-queue' } },
      );
      await fireEvent.submit(
        screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).form!,
      );
      await waitFor(() => expect(requestFromAPI).toHaveBeenCalledOnce());
      const request = vi.mocked(requestFromAPI).mock.calls[0]?.[1];
      const body = JSON.parse(String(request?.options?.body));
      expect(body.activityOptions.taskQueue.name).toBe('new-queue');
      expect(body.activityOptions.handoffOptions).toBeUndefined();
      expect(body.updateMask).not.toContain('handoffOptions');
    },
  );

  it('shows editable retry controls before a handoff timeout is set', () => {
    openDrawer(true);

    const configuration = screen.getByRole('group', {
      name: 'Async Handoff Configuration',
    });
    expect(
      within(configuration).getByRole('heading', {
        level: 5,
        name: 'Async Handoff Configuration',
      }),
    ).toBeTruthy();
    expect(within(configuration).queryByRole('checkbox')).toBeNull();
    expect(
      within(configuration).getByLabelText('Start to Async Handoff Timeout'),
    ).toBeTruthy();
    const policy = within(
      screen.getByRole('group', { name: 'Handoff Retry Policy' }),
    );
    expect(
      policy.getByRole('heading', { level: 5, name: 'Handoff Retry Policy' }),
    ).toBeTruthy();
    const fields = [
      'Maximum Attempts',
      'Backoff Coefficient',
      'Initial Interval',
      'Maximum Interval',
    ].map((label) => policy.getByLabelText<HTMLInputElement>(label));
    expect(policy.getAllByRole('spinbutton')).toEqual(fields);
    expect(fields.map((field) => field.value)).toEqual(['0', '2', '1', '']);
    expect(fields.every((field) => !field.disabled)).toBe(true);
    expect(
      policy.getByText(/before the server accepts the async handoff/),
    ).toBeTruthy();
    expect(
      policy.getByRole('spinbutton', {
        name: 'Maximum Interval',
        description: /leave blank or enter 0 to use the namespace default\./i,
      }),
    ).toBe(fields[3]);
  });

  it('saves retry edits after the last handoff timeout is cleared', async () => {
    openDrawer(true);
    const timeout = screen.getByLabelText('Start to Async Handoff Timeout');
    const policy = within(
      screen.getByRole('group', { name: 'Handoff Retry Policy' }),
    );
    await fireEvent.input(timeout, { target: { value: '5' } });
    await fireEvent.input(
      policy.getByRole('spinbutton', { name: /maximum attempts/i }),
      { target: { value: '3' } },
    );
    await fireEvent.input(timeout, { target: { value: '' } });
    await fireEvent.submit(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).form!,
    );
    await waitFor(() => expect(requestFromAPI).toHaveBeenCalledOnce());

    const request = vi.mocked(requestFromAPI).mock.calls[0]?.[1];
    const body = JSON.parse(String(request?.options?.body));
    expect(body.activityOptions.handoffOptions).toEqual({
      retryPolicy: { maximumAttempts: 3 },
    });
    expect(body.updateMask).toContain(
      'handoffOptions.retryPolicy.maximumAttempts',
    );
  });

  it('prefills stored handoff options when the capability is enabled', () => {
    openDrawer(true, {
      handoffOptions: {
        handoffToCloseTimeout: '30s',
        retryPolicy: { maximumAttempts: 3, maximumInterval: '45s' },
      },
    });

    const policy = within(
      screen.getByRole('group', { name: 'Handoff Retry Policy' }),
    );
    expect(
      policy.getByLabelText<HTMLInputElement>('Maximum Attempts').value,
    ).toBe('3');
    expect(
      policy.getByLabelText<HTMLInputElement>('Maximum Interval').value,
    ).toBe('45');
    expect(
      policy.getByLabelText<HTMLInputElement>('Initial Interval').value,
    ).toBe('');
    expect(
      policy.getByText('A value of 0 will be interpreted as unlimited.').id,
    ).toBe(
      policy
        .getByLabelText('Maximum Interval')
        .getAttribute('aria-describedby'),
    );
    expect(
      screen.getByLabelText<HTMLInputElement>('Handoff to Close Timeout').value,
    ).toBe('30');
  });

  it('requires the other phase timeout on blur when the overall timeout is cleared', async () => {
    openDrawer(true);

    const startToHandoff = screen.getByLabelText(
      'Start to Async Handoff Timeout',
    );
    const handoffToClose = screen.getByLabelText('Handoff to Close Timeout');
    await fireEvent.input(startToHandoff, { target: { value: '5' } });
    await fireEvent.blur(startToHandoff);
    expect(handoffToClose.getAttribute('aria-invalid')).toBeNull();

    const startToClose = screen.getByLabelText(
      'Start to Close Timeout Duration',
    );
    await fireEvent.input(startToClose, { target: { value: '' } });
    await fireEvent.blur(startToClose);

    await waitFor(() =>
      expect(handoffToClose.getAttribute('aria-invalid')).toBe('true'),
    );
    expect(startToHandoff.getAttribute('aria-invalid')).toBeNull();
  });

  it('saves both phase timeouts with no overall timeout or handoff retry override', async () => {
    openDrawer(true);
    await fireEvent.input(
      screen.getByLabelText('Start to Close Timeout Duration', {
        exact: false,
      }),
      { target: { value: '' } },
    );
    await fireEvent.input(
      screen.getByLabelText('Start to Async Handoff Timeout', { exact: false }),
      { target: { value: '5' } },
    );
    await fireEvent.input(
      screen.getByLabelText('Handoff to Close Timeout', { exact: false }),
      { target: { value: '20' } },
    );

    const save = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Save',
    });
    await fireEvent.submit(save.form!);
    await waitFor(() => expect(requestFromAPI).toHaveBeenCalledOnce());

    const request = vi.mocked(requestFromAPI).mock.calls[0]?.[1];
    const body = JSON.parse(String(request?.options?.body));
    expect(body.activityOptions.handoffOptions).toEqual({
      startToHandoffTimeout: '5s',
      handoffToCloseTimeout: '20s',
    });
    expect(body.activityOptions.startToCloseTimeout).toBeUndefined();
    expect(body.updateMask.split(',')).toEqual(
      expect.arrayContaining([
        'startToCloseTimeout',
        'handoffOptions.startToHandoffTimeout',
        'handoffOptions.handoffToCloseTimeout',
      ]),
    );
  });

  it.each([false, true])(
    'saves with blank new handoff retry numbers when adding a handoff timeout is %s',
    async (addTimeout) => {
      openDrawer(true);
      const policy = within(
        screen.getByRole('group', { name: 'Handoff Retry Policy' }),
      );
      const attempts = policy.getByRole('spinbutton', {
        name: /maximum attempts/i,
      });
      const coefficient = policy.getByRole('spinbutton', {
        name: /backoff coefficient/i,
      });
      for (const field of [attempts, coefficient]) {
        await fireEvent.input(field, { target: { value: '' } });
        await fireEvent.blur(field);
      }
      await fireEvent.input(
        screen.getByLabelText('Task Queue Name', { exact: false }),
        { target: { value: 'new-queue' } },
      );
      if (addTimeout) {
        await fireEvent.input(
          screen.getByLabelText('Start to Async Handoff Timeout'),
          { target: { value: '5' } },
        );
      }
      await fireEvent.submit(
        screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).form!,
      );
      await waitFor(() => expect(requestFromAPI).toHaveBeenCalledOnce());

      const request = vi.mocked(requestFromAPI).mock.calls[0]?.[1];
      const body = JSON.parse(String(request?.options?.body));
      expect(body.activityOptions.taskQueue.name).toBe('new-queue');
      expect(body.activityOptions.handoffOptions).toEqual(
        addTimeout ? { startToHandoffTimeout: '5s' } : undefined,
      );
      expect(body.updateMask).not.toContain('handoffOptions.retryPolicy');
    },
  );

  it.each([false, true])(
    'shows validation errors for cleared handoff retry numbers with regular retry errors set to %s',
    async (clearRegularRetry) => {
      openDrawer(true, {
        handoffOptions: {
          startToHandoffTimeout: '10s',
          retryPolicy: { maximumAttempts: 3, backoffCoefficient: 2 },
        },
      });
      const policy = within(
        screen.getByRole('group', { name: 'Handoff Retry Policy' }),
      );
      const attempts = policy.getByRole('spinbutton', {
        name: /maximum attempts/i,
      });
      const coefficient = policy.getByRole('spinbutton', {
        name: /backoff coefficient/i,
      });
      await fireEvent.input(attempts, { target: { value: '' } });
      await fireEvent.blur(attempts);
      await waitFor(() =>
        expect(attempts.getAttribute('aria-invalid')).toBe('true'),
      );
      expect(
        policy.getByText('Enter a whole number of 0 or more.'),
      ).toBeTruthy();

      await fireEvent.input(coefficient, { target: { value: '' } });
      await fireEvent.blur(coefficient);
      await waitFor(() =>
        expect(coefficient.getAttribute('aria-invalid')).toBe('true'),
      );
      expect(policy.getByText('Enter a number of 1 or more.')).toBeTruthy();

      if (clearRegularRetry) {
        const regularAttempts = screen.getByRole('spinbutton', {
          name: /Retry Max Attempts/,
        });
        const regularCoefficient = screen.getByRole('spinbutton', {
          name: /Retry Backoff Coefficient/,
        });
        await fireEvent.input(regularAttempts, { target: { value: '' } });
        await fireEvent.blur(regularAttempts);
        await waitFor(() =>
          expect(regularAttempts.getAttribute('aria-invalid')).toBe('true'),
        );
        await fireEvent.input(regularCoefficient, { target: { value: '' } });
        await fireEvent.blur(regularCoefficient);
        await waitFor(() => {
          expect(regularCoefficient.getAttribute('aria-invalid')).toBe('true');
          expect(regularAttempts.getAttribute('aria-invalid')).toBe('true');
          expect(attempts.getAttribute('aria-invalid')).toBe('true');
          expect(coefficient.getAttribute('aria-invalid')).toBe('true');
        });
      }

      await fireEvent.submit(
        screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).form!,
      );
      expect(requestFromAPI).not.toHaveBeenCalled();
    },
  );

  it('saves zero attempts and clears a retry interval on individual paths', async () => {
    openDrawer(true, {
      handoffOptions: {
        startToHandoffTimeout: '10s',
        retryPolicy: {
          backoffCoefficient: 2,
          maximumAttempts: 3,
          maximumInterval: '20s',
        },
      },
    });
    const policy = within(
      screen.getByRole('group', { name: 'Handoff Retry Policy' }),
    );
    await fireEvent.input(
      policy.getByRole('spinbutton', { name: 'Maximum Interval' }),
      { target: { value: '' } },
    );
    await fireEvent.input(
      policy.getByRole('spinbutton', { name: /maximum attempts/i }),
      { target: { value: '0' } },
    );
    await fireEvent.submit(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).form!,
    );
    await waitFor(() => expect(requestFromAPI).toHaveBeenCalledOnce());

    const request = vi.mocked(requestFromAPI).mock.calls[0]?.[1];
    const body = JSON.parse(String(request?.options?.body));
    expect(body.activityOptions.handoffOptions).toEqual({
      retryPolicy: { maximumAttempts: 0, maximumInterval: null },
    });
    expect(
      body.updateMask
        .split(',')
        .filter((path: string) =>
          path.startsWith('handoffOptions.retryPolicy'),
        ),
    ).toEqual([
      'handoffOptions.retryPolicy.maximumInterval',
      'handoffOptions.retryPolicy.maximumAttempts',
    ]);
  });
});
