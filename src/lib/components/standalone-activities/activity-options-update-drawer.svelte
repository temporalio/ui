<script lang="ts">
  import { page } from '$app/state';

  import ActivityOptionsForm from '$lib/components/activity/activity-options-form.svelte';
  import { updateActivityExecutionOptions } from '$lib/services/standalone-activities';
  import type { ActivityOptions } from '$lib/types';
  import type { ActivityExecutionInfo } from '$lib/types/activity-execution';
  import type { ActivityHandoffUpdate } from '$lib/utilities/activity-handoff-options';
  import { getIdentity } from '$lib/utilities/core-context';
  import { isActivityDelayed } from '$lib/utilities/delayed-activities';

  type Props = {
    open: boolean;
    namespace: string;
    activityExecutionInfo: ActivityExecutionInfo;
    onUpdate?: () => void;
  };

  let {
    open = $bindable(),
    namespace,
    activityExecutionInfo,
    onUpdate,
  }: Props = $props();

  const identity = getIdentity();

  const activityOptions = $derived({
    taskQueue: { name: activityExecutionInfo.taskQueue },
    scheduleToCloseTimeout: activityExecutionInfo.scheduleToCloseTimeout,
    scheduleToStartTimeout: activityExecutionInfo.scheduleToStartTimeout,
    startToCloseTimeout: activityExecutionInfo.startToCloseTimeout,
    heartbeatTimeout: activityExecutionInfo.heartbeatTimeout,
    startDelay: activityExecutionInfo.startDelay,
    retryPolicy: activityExecutionInfo.retryPolicy,
  }) as unknown as ActivityOptions;

  const canConfigureHandoff = $derived(
    page.data.namespace?.namespaceInfo?.capabilities
      ?.standaloneActivityHandoff === true,
  );

  const delayed = $derived(isActivityDelayed(activityExecutionInfo));

  const onSave = async (
    options: ActivityOptions,
    handoffUpdate?: ActivityHandoffUpdate,
  ) => {
    await updateActivityExecutionOptions(
      namespace,
      activityExecutionInfo.activityId ?? '',
      activityExecutionInfo.runId ?? '',
      options,
      identity,
      handoffUpdate,
    );
    onUpdate?.();
  };
</script>

<ActivityOptionsForm
  bind:open
  activityId={activityExecutionInfo.activityId ?? ''}
  {activityOptions}
  handoffOptions={activityExecutionInfo.handoffOptions}
  {onSave}
  namespace={page.data.namespace}
  {canConfigureHandoff}
  {delayed}
/>
