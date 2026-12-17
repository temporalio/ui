<script lang="ts">
  import DurationInput from '$lib/holocene/duration-input/duration-input.svelte';
  import Input from '$lib/holocene/input/input.svelte';
  import Label from '$lib/holocene/label.svelte';
  import { translate } from '$lib/i18n/translate';
  import {
    initialTimeoutUnit,
    TIMEOUT_UNITS,
  } from '$lib/services/standalone-activities';
  import type { HandoffOptionsForm } from '$lib/utilities/activity-handoff-options';

  interface Props {
    options: HandoffOptionsForm;
    initialOptions: HandoffOptionsForm;
    hasStoredRetryPolicy: boolean;
    errors?: Partial<Record<keyof HandoffOptionsForm, string[]>>;
    phaseTimeoutsRequired: boolean;
    onFieldBlur: () => void;
  }

  let {
    options = $bindable(),
    initialOptions,
    hasStoredRetryPolicy,
    errors,
    phaseTimeoutsRequired,
    onFieldBlur,
  }: Props = $props();

  const setField = <Field extends keyof HandoffOptionsForm>(
    field: Field,
    value: HandoffOptionsForm[Field],
  ) => {
    options = { ...options, [field]: value };
  };

  const timeoutFields = $derived([
    {
      field: 'startToHandoffTimeout',
      label: translate('standalone-activities.start-to-handoff-timeout'),
      description: translate(
        'standalone-activities.form-start-to-handoff-hint',
      ),
      required: phaseTimeoutsRequired,
    },
    {
      field: 'handoffToCloseTimeout',
      label: translate('standalone-activities.handoff-to-close-timeout'),
      description: translate(
        'standalone-activities.form-handoff-to-close-hint',
      ),
      required: phaseTimeoutsRequired,
    },
    {
      field: 'heartbeatTimeout',
      label: translate('standalone-activities.handoff-heartbeat-timeout'),
      description: translate(
        'standalone-activities.form-handoff-heartbeat-hint',
      ),
      required: false,
    },
  ] as const);
</script>

<fieldset class="space-y-4" aria-labelledby="async-handoff-configuration">
  <h5 id="async-handoff-configuration" tabindex="-1" class="scroll-mt-4">
    {translate('standalone-activities.form-handoff-configuration')}
  </h5>
  <p class="text-xs text-secondary">
    {translate('standalone-activities.form-handoff-description')}
  </p>

  {#each timeoutFields as { field, label, description, required } (field)}
    <DurationInput
      id="handoff-{field}"
      name="handoff.{field}"
      {label}
      {required}
      aria-required={required}
      hintText={errors?.[field]?.[0] ?? description}
      error={!!errors?.[field]?.[0]}
      bind:value={() => options[field], (value) => setField(field, value)}
      initialUnit={initialTimeoutUnit(initialOptions[field])}
      units={TIMEOUT_UNITS}
      min={0}
      onblur={onFieldBlur}
      inputClass="max-w-80"
    />
  {/each}

  <fieldset class="space-y-3" aria-labelledby="handoff-retry-policy-heading">
    <h5 id="handoff-retry-policy-heading">
      {translate('standalone-activities.form-handoff-retry-policy')}
    </h5>
    <p class="text-xs text-secondary">
      {translate('standalone-activities.form-handoff-retry-hint')}
    </p>
    <div>
      <Label
        for="handoff-retry-maximum-attempts"
        label={translate('standalone-activities.form-handoff-maximum-attempts')}
      />
      <p
        id="handoff-retry-maximum-attempts-description"
        class="mb-1 text-xs text-secondary"
      >
        {translate(
          hasStoredRetryPolicy
            ? 'activities.retry-max-attempts-description'
            : 'standalone-activities.form-retry-max-attempts-default-description',
        )}
      </p>
      <Input
        id="handoff-retry-maximum-attempts"
        name="handoff.maximumAttempts"
        type="number"
        inputmode="numeric"
        label={translate('standalone-activities.form-handoff-maximum-attempts')}
        labelHidden
        bind:value={
          () => options.maximumAttempts,
          (value) => setField('maximumAttempts', String(value ?? ''))
        }
        min={0}
        placeholder={hasStoredRetryPolicy
          ? undefined
          : initialOptions.maximumAttempts}
        onblur={onFieldBlur}
        error={!!errors?.maximumAttempts?.[0]}
        hintText={errors?.maximumAttempts?.[0] ?? ''}
        aria-describedby={errors?.maximumAttempts?.[0]
          ? 'handoff-retry-maximum-attempts-description handoff-retry-maximum-attempts-error'
          : 'handoff-retry-maximum-attempts-description'}
        inputContainerClass="w-24"
      />
    </div>
    <div>
      <Label
        for="handoff-retry-backoff-coefficient"
        label={translate(
          'standalone-activities.form-handoff-backoff-coefficient',
        )}
      />
      <p
        id="handoff-retry-backoff-description"
        class="mb-1 text-xs text-secondary"
      >
        {translate('activities.retry-backoff-coefficient-description')}
      </p>
      <Input
        id="handoff-retry-backoff-coefficient"
        name="handoff.backoffCoefficient"
        type="number"
        inputmode="decimal"
        label={translate(
          'standalone-activities.form-handoff-backoff-coefficient',
        )}
        labelHidden
        bind:value={
          () => options.backoffCoefficient,
          (value) => setField('backoffCoefficient', String(value ?? ''))
        }
        step={0.01}
        min={1}
        placeholder={hasStoredRetryPolicy
          ? undefined
          : initialOptions.backoffCoefficient}
        onblur={onFieldBlur}
        error={!!errors?.backoffCoefficient?.[0]}
        hintText={errors?.backoffCoefficient?.[0] ?? ''}
        aria-describedby={errors?.backoffCoefficient?.[0]
          ? 'handoff-retry-backoff-coefficient-error'
          : 'handoff-retry-backoff-description'}
        inputContainerClass="w-24"
      />
    </div>
    <DurationInput
      id="handoff-retry-initial-interval"
      name="handoff.initialInterval"
      label={translate('standalone-activities.form-handoff-initial-interval')}
      hintTextAbove={translate(
        hasStoredRetryPolicy
          ? 'standalone-activities.form-handoff-initial-interval-no-delay-hint'
          : 'standalone-activities.form-handoff-initial-interval-default-hint',
      )}
      inputmode="numeric"
      bind:value={
        () => options.initialInterval,
        (value) => setField('initialInterval', value)
      }
      initialUnit={initialTimeoutUnit(initialOptions.initialInterval)}
      units={TIMEOUT_UNITS}
      min={0}
      onblur={onFieldBlur}
      error={!!errors?.initialInterval?.[0]}
      hintText={errors?.initialInterval?.[0] ?? ''}
      inputClass="max-w-80"
    />
    <div>
      <DurationInput
        id="handoff-retry-maximum-interval"
        name="handoff.maximumInterval"
        label={translate('standalone-activities.form-handoff-maximum-interval')}
        bind:value={
          () => options.maximumInterval,
          (value) => setField('maximumInterval', value)
        }
        initialUnit={initialTimeoutUnit(initialOptions.maximumInterval)}
        units={TIMEOUT_UNITS}
        inputmode="numeric"
        min={0}
        onblur={onFieldBlur}
        error={!!errors?.maximumInterval?.[0]}
        hintText={errors?.maximumInterval?.[0] ?? ''}
        aria-describedby="handoff-retry-maximum-interval-hint"
        inputClass="max-w-80"
      />
      <p
        id="handoff-retry-maximum-interval-hint"
        class="mt-2 text-xs text-secondary"
      >
        {translate(
          hasStoredRetryPolicy
            ? 'standalone-activities.form-handoff-maximum-interval-unlimited-hint'
            : 'standalone-activities.form-retry-maximum-interval-default-hint',
        )}
      </p>
    </div>
  </fieldset>
</fieldset>
