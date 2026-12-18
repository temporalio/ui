<script lang="ts">
  import ScheduleFormView from '$lib/components/schedule/schedule-form/form.svelte';
  import type { ScheduleFormData } from '$lib/components/schedule/types';
  import { submitCreateSchedule } from '$lib/stores/schedules';
  import { getIdentity } from '$lib/utilities/core-context';
  import { requiredParam } from '$lib/utilities/route-params';

  const identity = getIdentity();
  const namespace = $derived(requiredParam('namespace'));

  const handleCreate = async (formData: ScheduleFormData) => {
    await submitCreateSchedule(formData, {
      namespace,
      identity,
    });
  };
</script>

<ScheduleFormView {namespace} onSubmit={handleCreate} />
