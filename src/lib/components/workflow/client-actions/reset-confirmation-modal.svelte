<script lang="ts">
  import { writable, type Writable } from 'svelte/store';

  import Checkbox from '$lib/holocene/checkbox.svelte';
  import Input from '$lib/holocene/input/input.svelte';
  import Modal from '$lib/holocene/modal.svelte';
  import Option from '$lib/holocene/select/option.svelte';
  import Select from '$lib/holocene/select/select.svelte';
  import { translate } from '$lib/i18n/translate';
  import { Action } from '$lib/models/workflow-actions';
  import { resetWorkflow } from '$lib/services/workflow-service';
  import { resetWorkflows } from '$lib/stores/reset-workflows';
  import { temporalVersion } from '$lib/stores/versions';
  import { triggerRefresh } from '$lib/stores/workflow-run';
  import type { WorkflowEvents } from '$lib/types/events';
  import type { WorkflowExecution } from '$lib/types/workflows';
  import { getIdentity } from '$lib/utilities/core-context';
  import { isNetworkError } from '$lib/utilities/is-network-error';
  import { serverMeetsMinimumVersion } from '$lib/utilities/version-check';

  interface Props {
    open: boolean;
    workflow: WorkflowExecution;
    resetEvents: WorkflowEvents;
    namespace: string;
  }

  let {
    open = $bindable(),
    workflow,
    resetEvents,
    namespace,
  }: Props = $props();

  let error = $state('');
  let loading = $state(false);
  let eventId: Writable<string> = writable('');
  let reason = $state('');
  let includeSignals = $state(true);
  let excludeSignals = $state(false);
  let excludeUpdates = $state(false);

  const identity = getIdentity();

  const hideResetModal = () => {
    open = false;
    includeSignals = true;
    excludeSignals = false;
    excludeUpdates = false;
    $eventId = '';
    reason = '';
  };

  const getResetErrorMessage = (err: unknown): string => {
    if (!isNetworkError(err) || !err.message) {
      return translate('common.unknown-error');
    }
    if (err.message.includes('must be at the boundary')) {
      return translate('workflows.reset-event-not-at-boundary');
    }
    return err.message;
  };

  const reset = async () => {
    error = '';
    loading = true;
    try {
      const response = await resetWorkflow({
        namespace,
        workflow,
        eventId: $eventId,
        reason,
        includeSignals,
        excludeSignals,
        excludeUpdates,
        identity,
      });

      if (response && response.runId) {
        resetWorkflows.update((previous) => ({
          ...previous,
          [workflow.runId]: response.runId,
        }));
      }
      triggerRefresh(Action.Reset);
      hideResetModal();
    } catch (err) {
      error = getResetErrorMessage(err);
    } finally {
      loading = false;
    }
  };
</script>

<Modal
  id="reset-confirmation-modal"
  data-testid="reset-confirmation-modal"
  confirmText={translate('common.confirm')}
  cancelText={translate('common.cancel')}
  bind:error
  bind:open
  {loading}
  onConfirmModal={reset}
  onCancelModal={hideResetModal}
  confirmDisabled={!$eventId}
>
  {#snippet titleSnippet()}
    <h3>{translate('workflows.reset-modal-title')}</h3>
  {/snippet}
  {#snippet content()}
    <div class="flex w-full flex-col gap-4">
      <Select
        data-testid="workflow-reset-event-id-select"
        menuClass="max-h-[16rem]"
        label={translate('workflows.reset-event-radio-group-description')}
        bind:value={$eventId}
        id="reset-event-id"
        required
      >
        {#each resetEvents as event (event.eventId)}
          <Option value={event.id}>{event.id} - {event.eventType}</Option>
        {/each}
      </Select>
      {#if serverMeetsMinimumVersion('1.24.0', $temporalVersion)}
        <Checkbox
          id="reset-exclude-signals-checkbox"
          data-testid="reset-exclude-signals-checkbox"
          bind:checked={excludeSignals}
          label={translate('workflows.reset-exclude-signals')}
        />
        <Checkbox
          id="reset-exclude-updates-checkbox"
          data-testid="reset-exclude-updates-checkbox"
          bind:checked={excludeUpdates}
          label={translate('workflows.reset-exclude-updates')}
        />
      {:else}
        <Checkbox
          id="reset-include-signals-checkbox"
          data-testid="reset-include-signals-checkbox"
          bind:checked={includeSignals}
          label={translate('workflows.reset-reapply-type-label')}
        />
      {/if}

      <Input
        id="reset-reason"
        bind:value={reason}
        label={translate('common.reason-optional')}
        placeholder={translate('common.reason-placeholder')}
      />
    </div>
  {/snippet}
</Modal>
