<script lang="ts">
  import ScheduleFormView from '$lib/components/schedule/schedule-form/form.svelte';
  import type { ScheduleFormData } from '$lib/components/schedule/types';
  import Loading from '$lib/holocene/loading.svelte';
  import { fetchSchedule } from '$lib/services/schedule-service';
  import { submitEditSchedule } from '$lib/stores/schedules';
  import type { DescribeFullSchedule } from '$lib/types/schedule';
  import { getIdentity } from '$lib/utilities/core-context';
  import { decodeURIForSvelte } from '$lib/utilities/encode-uri';
  import { requiredParam } from '$lib/utilities/route-params';

  const identity = getIdentity();
  const namespace = $derived(requiredParam('namespace'));
  const scheduleId = $derived(requiredParam('schedule'));

  const scheduleFetch = $derived(
    fetchSchedule({
      namespace,
      scheduleId: decodeURIForSvelte(scheduleId),
    }),
  );

  const handleEdit =
    (schedule: DescribeFullSchedule) => async (formData: ScheduleFormData) => {
      await submitEditSchedule(formData, schedule, {
        namespace,
        identity,
        scheduleId,
      });
    };
</script>

{#await scheduleFetch}
  <Loading />
{:then schedule}
  <ScheduleFormView {namespace} onSubmit={handleEdit(schedule)} {schedule} />
{/await}
