<script lang="ts">
  import { get, writable } from 'svelte/store';

  import { flushSync, onDestroy, onMount } from 'svelte';
  import { superForm } from 'sveltekit-superforms';
  import { zodClient } from 'sveltekit-superforms/adapters';
  import { twMerge } from 'tailwind-merge';
  import z from 'zod/v3';

  import { page } from '$app/state';

  import HandoffOptionsFields from '$lib/components/standalone-activities/handoff-options-fields.svelte';
  import Alert from '$lib/holocene/alert.svelte';
  import Button from '$lib/holocene/button.svelte';
  import Card from '$lib/holocene/card.svelte';
  import DurationInput, {
    DAYS,
    DEFAULT_UNITS,
    SECONDS,
  } from '$lib/holocene/duration-input/duration-input.svelte';
  import Input from '$lib/holocene/input/input.svelte';
  import Label from '$lib/holocene/label.svelte';
  import Link from '$lib/holocene/link.svelte';
  import MarkdownEditor from '$lib/holocene/markdown-editor/markdown-editor.svelte';
  import Option from '$lib/holocene/select/option.svelte';
  import Select from '$lib/holocene/select/select.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconChevronDown, IconChevronUp } from '$lib/io/icon';
  import {
    encodings,
    type PayloadInputEncoding,
  } from '$lib/models/payload-encoding';
  import { getActivityPollers } from '$lib/services/pollers-service';
  import {
    fetchInitialValuesForStartActivity,
    initialTimeoutUnit,
    startStandaloneActivity,
    TIMEOUT_UNITS,
  } from '$lib/services/standalone-activities';
  import {
    customSearchAttributes,
    type SearchAttributesSchema,
  } from '$lib/stores/search-attributes';
  import { toaster } from '$lib/stores/toaster';
  import {
    type ActivityHandoffOptions,
    activityIDConflictPolicyOptions,
    activityIDReusePolicyOptions,
  } from '$lib/types/activity-execution';
  import {
    handoffOptionsFormSchema,
    handoffOptionsForStart,
    hasOverallActivityTimeout,
    initialHandoffOptions,
    isHandoffConfigured,
    isPositiveActivityDuration,
    validateHandoffOptions,
    withHandoffRetryNumberDefaults,
  } from '$lib/utilities/activity-handoff-options';
  import { getIdentity } from '$lib/utilities/core-context';
  import {
    routeForStandaloneActivityDetails,
    routeForTaskQueue,
  } from '$lib/utilities/route-for';
  import { fromScreamingEnum } from '$lib/utilities/screaming-enums';

  import type { StandaloneActivityFormDefaults } from './types';
  import Message from '../../form/message.svelte';
  import PayloadInputWithEncoding from '../../payload-input-with-encoding.svelte';
  import RandomUuidButton from '../../random-uuid-button.svelte';
  import RetryPolicyInput from '../../retry-policy-input.svelte';
  import AddSearchAttributes from '../../workflow/add-search-attributes.svelte';
  import StartDelayGuard from '../start-delay-guard.svelte';

  interface Props {
    namespace: string;
  }

  const { namespace }: Props = $props();
  const taskQueueParam = page.url.searchParams.get('taskQueue') ?? '';
  const canConfigureHandoff = $derived(
    page.data.namespace?.namespaceInfo?.capabilities
      ?.standaloneActivityHandoff === true,
  );
  const initialHandoff = initialHandoffOptions(undefined);

  const timeoutParam = (name: string) => {
    const value = page.url.searchParams.get(name) ?? '';
    return /^\d+(\.\d+)?$/.test(value) ? `${value}s` : value;
  };

  const formDefaults = $derived<StandaloneActivityFormDefaults>({
    namespace,
    identity: getIdentity() ?? '',
    encoding: 'json/plain',
    activityId: page.url.searchParams.get('activityId') ?? '',
    activityType: page.url.searchParams.get('activityType') ?? '',
    taskQueue: taskQueueParam,
    startToCloseTimeout: timeoutParam('startToCloseTimeout'),
    scheduleToCloseTimeout: timeoutParam('scheduleToCloseTimeout'),
  });

  const encoding = writable<PayloadInputEncoding>('json/plain');

  let searchAttributes = $state<SearchAttributesSchema>([]);
  let taskQueueActive = $state<boolean | null>(null);
  let advancedOptionsVisible = $state(false);
  let copiedHandoff = $state<ActivityHandoffOptions>();
  const handoffFieldDefaults = $derived(initialHandoffOptions(copiedHandoff));
  const handoffFieldsVisible = $derived(
    canConfigureHandoff && advancedOptionsVisible,
  );

  const openHandoffOptions = () => {
    if (advancedOptionsVisible) return;

    flushSync(() => {
      advancedOptionsVisible = true;
    });
  };

  const hasHandoffOptions = (data: typeof initialHandoff) =>
    canConfigureHandoff &&
    isHandoffConfigured(data, initialHandoff, copiedHandoff);

  const schema = z
    .object({
      identity: z.string(),
      namespace: z.string(),
      activityId: z.string().min(1, {
        message: translate('standalone-activities.form-activity-id-required'),
      }),
      taskQueue: z.string().min(1, {
        message: translate('standalone-activities.form-task-queue-required'),
      }),
      activityType: z.string().min(1, {
        message: translate('standalone-activities.form-activity-type-required'),
      }),
      input: z.string().default(''),
      startToCloseTimeout: z.string().default(''),
      scheduleToCloseTimeout: z.string().default(''),
      handoff: handoffOptionsFormSchema,
      encoding: z.enum(encodings).default('json/plain'),
      messageType: z.string().default(''),
      summary: z.string().default(''),
      details: z.string().default(''),
      scheduleToStartTimeout: z.string().default(''),
      startDelay: z.string().default(''),
      heartbeatTimeout: z.string().default(''),
      initialInterval: z.string().default(''),
      backoffCoefficient: z.string().default(''),
      maximumInterval: z.string().default(''),
      maximumAttempts: z.string().default(''),
      idReusePolicy: z.string().optional(),
      idConflictPolicy: z.string().optional(),
    })
    .superRefine((data, context) => {
      const hasOverallTimeout = hasOverallActivityTimeout(data);
      const handoffConfigured = hasHandoffOptions(data.handoff);
      if (!hasOverallTimeout && !handoffConfigured) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['startToCloseTimeout'],
          message: translate('standalone-activities.form-timeout-required'),
        });
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['scheduleToCloseTimeout'],
          message: translate('standalone-activities.form-timeout-required'),
        });
      }
      if (canConfigureHandoff) {
        validateHandoffOptions(
          withHandoffRetryNumberDefaults(
            data.handoff,
            initialHandoff,
            undefined,
          ),
          {
            handoffConfigured,
            phaseTimeoutsRequired: handoffConfigured && !hasOverallTimeout,
          },
          context,
        );
      }
    });

  // svelte-ignore state_referenced_locally
  const initialData: z.infer<typeof schema> = {
    ...formDefaults,
    input: '',
    messageType: '',
    scheduleToStartTimeout: '',
    startDelay: '',
    summary: '',
    details: '',
    heartbeatTimeout: '',
    handoff: initialHandoff,
    initialInterval: '',
    backoffCoefficient: '',
    maximumInterval: '',
    maximumAttempts: '',
    idReusePolicy: '',
    idConflictPolicy: '',
  };

  const { form, enhance, errors, message, validateForm, isTainted } = superForm(
    initialData,
    {
      SPA: true,
      dataType: 'json',
      resetForm: false,
      invalidateAll: false,
      validators: zodClient(schema),
      onUpdate: async ({ form }) => {
        if (!form.valid) {
          if (form.errors.handoff) advancedOptionsVisible = true;
          return;
        }

        try {
          const handoffOptions = canConfigureHandoff
            ? handoffOptionsForStart(
                form.data.handoff,
                initialHandoff,
                copiedHandoff,
              )
            : undefined;
          const { runId } = await startStandaloneActivity({
            ...form.data,
            handoffOptions,
            searchAttributes,
          });
          if (!runId) return;

          toaster.push({
            duration: 5000,
            variant: 'success',
            message: translate('standalone-activities.form-activity-started'),
            link: routeForStandaloneActivityDetails({
              namespace,
              activityId: form.data.activityId,
              runId,
            }),
          });
          return { type: 'success' };
        } catch (error) {
          console.error(error);
          return {
            type: 'error',
          };
        }
      },
    },
  );

  const handoffConfigured = $derived(hasHandoffOptions($form.handoff));

  const validateHandoffFields = async () => {
    if (!canConfigureHandoff) return;

    const { errors: timeoutErrors } = await validateForm({ update: false });
    errors.update((current) => ({
      ...current,
      startToCloseTimeout: timeoutErrors.startToCloseTimeout,
      scheduleToCloseTimeout: timeoutErrors.scheduleToCloseTimeout,
      handoff: timeoutErrors.handoff,
    }));
  };

  const unsubscribe = encoding.subscribe((e) => {
    $form.encoding = e;
  });

  onMount(async () => {
    checkTaskQueue(taskQueueParam);

    const activityIdParam = page.url.searchParams.get('activityId') ?? '';
    const runIdParam = page.url.searchParams.get('runId') ?? '';

    if (!activityIdParam || !runIdParam) return;

    const initialValues = await fetchInitialValuesForStartActivity(
      namespace,
      activityIdParam,
      runIdParam,
    );

    $form.input = initialValues.input;
    encoding.set(initialValues.encoding);
    $form.messageType = initialValues.messageType;
    $form.summary = initialValues.summary;
    $form.details = initialValues.details;
    if (
      canConfigureHandoff &&
      initialValues.handoffOptions &&
      !isTainted('handoff')
    ) {
      copiedHandoff = initialValues.handoffOptions;
      $form.handoff = handoffFieldDefaults;
    }

    if (initialValues.searchAttributes) {
      const customAttrs = get(customSearchAttributes);
      const newAttrs = Object.entries(initialValues.searchAttributes)
        .filter(([key]) => key in customAttrs)
        .map(([key, value]) => ({
          label: key,
          value,
          type: customAttrs[key],
        }));
      searchAttributes = [...searchAttributes, ...newAttrs];
    }

    const hasAdvancedData =
      Object.keys(initialValues.searchAttributes ?? {}).length > 0 ||
      !!initialValues.summary ||
      !!initialValues.details ||
      !!copiedHandoff;

    advancedOptionsVisible = advancedOptionsVisible || hasAdvancedData;
  });

  onDestroy(() => {
    unsubscribe?.();
  });

  const checkTaskQueue = async (queue: string) => {
    if (!queue) return;
    taskQueueActive = null;
    const response = await getActivityPollers({ namespace, queue });
    if (response.pollers && response.pollers.length > 0) {
      taskQueueActive = true;
    } else {
      taskQueueActive = false;
    }
  };
</script>

<form
  class="max-w-[45rem] space-y-4 [&_input[type=number]]:min-w-0"
  use:enhance
  novalidate
>
  <Message value={$message} />

  <Input
    class="grow"
    label={translate('standalone-activities.form-activity-id-label')}
    required
    id="activityId"
    bind:value={$form.activityId}
    error={!!$errors?.activityId}
    hintText={$errors?.activityId?.[0]}
  >
    {#snippet afterInput()}
      <RandomUuidButton class="ml-2.5" bind:value={$form.activityId} />
    {/snippet}
  </Input>

  <Input
    id="taskQueue"
    required
    label={translate('standalone-activities.form-task-queue-label')}
    bind:value={$form.taskQueue}
    error={!!$errors.taskQueue}
    hintText={$errors.taskQueue?.[0]}
    onblur={() => checkTaskQueue($form.taskQueue)}
  />
  {#if taskQueueActive !== null}
    <Alert
      intent={taskQueueActive ? 'success' : 'error'}
      title={taskQueueActive
        ? 'Task Queue is active'
        : 'Task Queue is inactive'}
    >
      <div class="flex w-full items-center justify-between">
        <Link
          href={routeForTaskQueue({ namespace, queue: $form.taskQueue })}
          newTab
        >
          View Task Queue
        </Link>
      </div>
    </Alert>
  {/if}
  <Input
    id="activityType"
    required
    label={translate('standalone-activities.form-activity-type-label')}
    bind:value={$form.activityType}
    error={!!$errors.activityType}
    hintText={$errors.activityType?.[0]}
  />

  <PayloadInputWithEncoding
    bind:input={$form.input}
    bind:messageType={$form.messageType}
    {encoding}
  />

  <Card
    class={twMerge(
      'space-y-4',
      $errors.startToCloseTimeout ? 'border-danger' : '',
    )}
  >
    <h5>{translate('standalone-activities.form-options-heading')}</h5>
    <p class="text-xs text-secondary">
      {#if canConfigureHandoff}
        {translate(
          'standalone-activities.form-options-timeout-with-handoff-hint',
        )}
        <a
          href="#async-handoff-configuration"
          class="text-primary underline underline-offset-2 hover:text-brand"
          onclick={openHandoffOptions}>{translate('common.more-options')}</a
        >.
      {:else}
        {translate('standalone-activities.form-options-timeout-hint')}
      {/if}
    </p>

    <DurationInput
      id="startToCloseTimeout"
      label={translate(
        'standalone-activities.form-start-to-close-timeout-label',
      )}
      required={!handoffConfigured &&
        !isPositiveActivityDuration($form.scheduleToCloseTimeout)}
      hintTextAbove={translate(
        'standalone-activities.form-start-to-close-timeout-hint',
      )}
      bind:value={$form.startToCloseTimeout}
      initialUnit={initialTimeoutUnit($form.startToCloseTimeout)}
      units={TIMEOUT_UNITS}
      onblur={validateHandoffFields}
      inputClass="max-w-80"
    />

    <DurationInput
      id="scheduleToCloseTimeout"
      label={translate(
        'standalone-activities.form-schedule-to-close-timeout-label',
      )}
      required={!handoffConfigured &&
        !isPositiveActivityDuration($form.startToCloseTimeout)}
      hintTextAbove={translate(
        'standalone-activities.form-schedule-to-close-timeout-hint',
      )}
      bind:value={$form.scheduleToCloseTimeout}
      initialUnit={initialTimeoutUnit($form.scheduleToCloseTimeout)}
      units={TIMEOUT_UNITS}
      onblur={validateHandoffFields}
      inputClass="max-w-80"
    />

    <DurationInput
      id="scheduleToStartTimeout"
      label={translate(
        'standalone-activities.form-schedule-to-start-timeout-label',
      )}
      hintTextAbove={translate(
        'standalone-activities.form-schedule-to-start-timeout-hint',
      )}
      bind:value={$form.scheduleToStartTimeout}
      initialUnit={initialTimeoutUnit($form.scheduleToStartTimeout)}
      units={TIMEOUT_UNITS}
      inputClass="max-w-80"
    />

    {#if $errors.startToCloseTimeout}
      <p class="text-xs text-danger">
        {$errors.startToCloseTimeout}
      </p>
    {/if}

    <StartDelayGuard namespace={page.data.namespace}>
      <DurationInput
        id="startDelay"
        label={translate('standalone-activities.form-start-delay-label')}
        bind:value={$form.startDelay}
        initialUnit={SECONDS.label}
        units={[...DEFAULT_UNITS, DAYS]}
        hintTextAbove={translate('standalone-activities.form-start-delay-hint')}
        inputClass="max-w-80"
      />
    </StartDelayGuard>
  </Card>

  {#if advancedOptionsVisible}
    <Card
      class="space-y-4"
      data-testid="start-standalone-activity-add-search-attributes"
    >
      <div class="space-y-2">
        <h5>
          {translate('standalone-activities.form-search-attributes-heading')}
        </h5>
        <p class="text-secondary">
          {translate(
            'standalone-activities.form-search-attributes-description',
          )}
        </p>
      </div>
      <AddSearchAttributes
        variant="secondary"
        bind:attributesToAdd={searchAttributes}
      />
    </Card>

    <Card
      class="space-y-4"
      data-testid="start-standalone-activity-add-metadata"
    >
      <div class="space-y-2">
        <h5>{translate('standalone-activities.form-user-metadata-heading')}</h5>
        <p class="text-secondary">
          {translate('standalone-activities.form-user-metadata-description')}
        </p>
      </div>
      <div class="space-y-2">
        <Label label={translate('workflows.summary')} for="summary" />
        <MarkdownEditor bind:content={$form.summary} />
      </div>
      <div class="space-y-2">
        <Label label={translate('workflows.details')} for="details" />
        <MarkdownEditor bind:content={$form.details} />
      </div>
    </Card>

    <Card class="space-y-4">
      <h5>{translate('standalone-activities.form-retry-policy-heading')}</h5>
      <RetryPolicyInput
        bind:initialInterval={$form.initialInterval}
        bind:backoffCoefficient={
          () => $form.backoffCoefficient,
          (value) => ($form.backoffCoefficient = String(value ?? ''))
        }
        bind:maximumInterval={$form.maximumInterval}
        bind:maximumAttempts={
          () => $form.maximumAttempts,
          (value) => ($form.maximumAttempts = String(value ?? ''))
        }
      />
    </Card>

    <Card>
      <DurationInput
        id="heartbeatTimeout"
        label={translate('standalone-activities.form-heartbeat-timeout-label')}
        hintTextAbove={translate(
          handoffConfigured
            ? 'standalone-activities.form-post-handoff-heartbeat-hint'
            : 'standalone-activities.form-heartbeat-timeout-hint',
        )}
        bind:value={$form.heartbeatTimeout}
        initialUnit={initialTimeoutUnit($form.heartbeatTimeout)}
        units={TIMEOUT_UNITS}
        inputClass="max-w-80"
      />
    </Card>

    <Card class="space-y-4">
      <h5>{translate('standalone-activities.form-id-policies-heading')}</h5>
      <p class="text-xs text-secondary">
        {translate('standalone-activities.form-id-policies-description')}
      </p>

      <Select
        label={translate('standalone-activities.form-id-reuse-policy-label')}
        id="start-standalone-activity-id-reuse-policy-select"
        bind:value={$form.idReusePolicy}
      >
        {#each activityIDReusePolicyOptions as option, i (i)}
          <Option value={option}
            >{fromScreamingEnum(option, 'ActivityIdReusePolicy')}</Option
          >
        {/each}
      </Select>

      <Select
        label={translate('standalone-activities.form-id-conflict-policy-label')}
        id="start-standalone-activity-id-conflict-policy-select"
        bind:value={$form.idConflictPolicy}
      >
        {#each activityIDConflictPolicyOptions as option, i (i)}
          <Option value={option}
            >{fromScreamingEnum(option, 'ActivityIdConflictPolicy')}</Option
          >
        {/each}
      </Select>
    </Card>
  {/if}

  {#if handoffFieldsVisible}
    <Card>
      {#key copiedHandoff}
        <HandoffOptionsFields
          bind:options={$form.handoff}
          initialOptions={handoffFieldDefaults}
          hasStoredRetryPolicy={false}
          errors={$errors.handoff}
          phaseTimeoutsRequired={handoffConfigured &&
            !hasOverallActivityTimeout($form)}
          onFieldBlur={validateHandoffFields}
        />
      {/key}
    </Card>
  {/if}

  <div class="flex items-center justify-between">
    <Button
      type="button"
      variant="ghost"
      TrailingIcon={advancedOptionsVisible ? IconChevronUp : IconChevronDown}
      data-testid="start-standalone-activity-more-options"
      onclick={() => (advancedOptionsVisible = !advancedOptionsVisible)}
    >
      {translate('common.more-options')}
    </Button>

    <Button data-testid="start-standalone-activity-submit-button" type="submit">
      {translate('standalone-activities.start-standalone-activity')}
    </Button>
  </div>
</form>
