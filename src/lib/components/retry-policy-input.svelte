<script lang="ts">
  import DurationInput from '$lib/holocene/duration-input/duration-input.svelte';
  import Input from '$lib/holocene/input/input.svelte';
  import Label from '$lib/holocene/label.svelte';
  import { translate } from '$lib/i18n/translate';

  interface Props {
    initialInterval: string;
    backoffCoefficient: string;
    maximumInterval: string;
    maximumAttempts: string;
  }

  let {
    initialInterval = $bindable(),
    backoffCoefficient = $bindable(),
    maximumAttempts = $bindable(),
    maximumInterval = $bindable(),
  }: Props = $props();
</script>

{#snippet fieldDescription(id: string, label: string, description: string)}
  <Label for={id} id="{id}-label" {label} />
  <p id="{id}-description" class="mb-1 text-xs text-secondary">
    {description}
  </p>
{/snippet}

<div class="space-y-2">
  <DurationInput
    label="Initial Interval"
    id="initial-interval-input"
    hintTextAbove={translate(
      'activities.retry-initial-interval-duration-description',
    )}
    bind:value={initialInterval}
    inputClass="max-w-80"
  />
  <div>
    {@render fieldDescription(
      'backoff-coefficient-input',
      'Backoff Coefficient',
      translate('activities.retry-backoff-coefficient-description'),
    )}
    <Input
      type="number"
      label="Backoff Coefficient"
      labelHidden
      id="backoff-coefficient-input"
      aria-labelledby="backoff-coefficient-input-label"
      aria-describedby="backoff-coefficient-input-description"
      bind:value={backoffCoefficient}
      inputContainerClass="w-24"
    />
  </div>
  <div>
    {@render fieldDescription(
      'maximum-interval-input',
      'Maximum Interval',
      translate(
        'standalone-activities.form-retry-maximum-interval-default-hint',
      ),
    )}
    <DurationInput
      label="Maximum Interval"
      labelHidden
      id="maximum-interval-input"
      bind:value={maximumInterval}
      aria-labelledby="maximum-interval-input-label"
      aria-describedby="maximum-interval-input-description"
      inputClass="max-w-80"
    />
  </div>
  <div>
    {@render fieldDescription(
      'maximum-attempts-input',
      'Maximum Attempts',
      translate(
        'standalone-activities.form-retry-max-attempts-default-description',
      ),
    )}
    <Input
      type="number"
      label="Maximum Attempts"
      labelHidden
      id="maximum-attempts-input"
      aria-labelledby="maximum-attempts-input-label"
      aria-describedby="maximum-attempts-input-description"
      bind:value={maximumAttempts}
      inputContainerClass="w-24"
    />
  </div>
</div>
