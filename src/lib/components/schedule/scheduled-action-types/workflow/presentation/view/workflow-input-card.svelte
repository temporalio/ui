<script lang="ts">
  import Panel from '$lib/components/panel.svelte';
  import InputAndResultsPayload from '$lib/components/workflow/input-and-results-payload.svelte';
  import { translate } from '$lib/i18n/translate';

  import type { WorkflowSchedule } from '../../types';

  type Props = {
    schedule: WorkflowSchedule;
    scheduleId: string;
  };

  let { schedule, scheduleId }: Props = $props();

  const input = $derived(
    schedule.schedule.action.startWorkflow.input ?? undefined,
  );
</script>

<Panel
  class="flex w-full flex-col gap-4 rounded-lg border-primary p-6"
  as="section"
>
  <h2 class="text-2xl font-medium">
    {translate('schedules.workflow-input')}
  </h2>
  <InputAndResultsPayload
    title={translate('schedules.workflow-input')}
    content={input}
    payloadDownloadFilenameData={{ scheduleId, type: 'input' }}
  />
</Panel>
