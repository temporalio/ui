<script lang="ts">
  import type { Snippet } from 'svelte';
  import { superForm } from 'sveltekit-superforms';
  import { zodClient } from 'sveltekit-superforms/adapters';
  import { twMerge as merge } from 'tailwind-merge';
  import { z } from 'zod/v3';

  import Message from '$lib/components/form/message.svelte';
  import IsOssGuard from '$lib/components/is-oss-guard.svelte';
  import Button from '$lib/holocene/button.svelte';
  import Card from '$lib/holocene/card.svelte';
  import Combobox from '$lib/holocene/combobox/combobox.svelte';
  import Input from '$lib/holocene/input/input.svelte';
  import Label from '$lib/holocene/label.svelte';
  import MarkdownEditor from '$lib/holocene/markdown-editor/markdown-editor.svelte';
  import Tooltip from '$lib/holocene/tooltip.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconNamespaceSwitcher, IconSearch } from '$lib/io/icon';
  import type { NexusEndpoint } from '$lib/types/nexus';

  type Props = {
    targetNamespaceList: { namespace: string }[];
    callerNamespaceList: { namespace: string }[];
    nameRegexPattern: RegExp;
    nameHintText?: string;
    isCloud: boolean;
    cancelHref: string;
    submitButtonText: string;
    onSubmit: (formData: NexusFormData) => Promise<void>;
    endpoint?: NexusEndpoint;
    nameDisabled?: boolean;
    footer?: Snippet<[{ submitting: boolean }]>;
    nameLeading?: Snippet;
    afterDescription?: Snippet<[CallerSelection]>;
    callerNamespaceDescription?: (
      args: CallerNamespaceDescriptionArgs,
    ) => string | undefined;
    fieldsInert?: boolean;
    submitDisabled?: boolean;
    class?: string;
    card?: boolean;
    validateNamespacesExist?: ValidateNamespacesExist;
  };

  let {
    targetNamespaceList,
    callerNamespaceList,
    nameRegexPattern,
    nameHintText = translate('nexus.endpoint-name-hint'),
    isCloud,
    cancelHref,
    submitButtonText,
    onSubmit,
    endpoint = undefined,
    nameDisabled = false,
    footer,
    nameLeading,
    afterDescription,
    callerNamespaceDescription,
    fieldsInert = false,
    submitDisabled = false,
    class: className = '',
    card = false,
    validateNamespacesExist,
  }: Props = $props();

  export type NexusFormData = {
    name: string;
    descriptionString: string;
    targetNamespace: string;
    taskQueue: string;
    allowedCallerNamespaces: string[];
  };

  export type CallerSelection = {
    targetNamespace: string;
    allowedCallerNamespaces: string[];
  };

  export type CallerNamespaceDescriptionArgs = {
    namespace: string;
    targetNamespace: string;
  };

  export type ValidateNamespacesExist = (args: {
    namespaceIds: string[];
  }) => Promise<{ existingNamespaceIds: string[] }>;

  const createNexusSchema = (
    pattern: RegExp,
    requireCallerNamespaces: boolean,
  ) =>
    z.object({
      name: z
        .string()
        .min(3, translate('nexus.endpoint-name-hint'))
        .max(200, translate('nexus.endpoint-name-hint'))
        .refine((val) => pattern.test(val), {
          message: translate('nexus.endpoint-name-hint'),
        }),
      descriptionString: z
        .string()
        .optional()
        .default('')
        .transform((val) => val.trim()),
      targetNamespace: z
        .string()
        .min(1, translate('nexus.target-namespace-required')),
      taskQueue: z.string().min(1, translate('nexus.task-queue-required')),
      allowedCallerNamespaces: requireCallerNamespaces
        ? z
            .array(z.string())
            .min(1, translate('nexus.caller-namespace-required'))
        : z.array(z.string()).default([]),
    });

  const initialData: NexusFormData = {
    name: endpoint?.spec?.name || '',
    descriptionString: endpoint?.spec?.descriptionString || '',
    targetNamespace: endpoint?.spec?.target?.worker?.namespace || '',
    taskQueue: endpoint?.spec?.target?.worker?.taskQueue || '',
    allowedCallerNamespaces: endpoint?.spec?.allowedCallerNamespaces || [],
  };

  const superform = superForm(initialData, {
    SPA: true,
    validators: zodClient(createNexusSchema(nameRegexPattern, isCloud)),
    resetForm: false,
    dataType: 'json',
    onUpdate: async ({ form, cancel }) => {
      if (!form.valid || fieldsInert || submitDisabled) return;

      if (
        isCloud &&
        validateNamespacesExist &&
        form.data.allowedCallerNamespaces.length > 0
      ) {
        try {
          const { existingNamespaceIds } = await validateNamespacesExist({
            namespaceIds: form.data.allowedCallerNamespaces,
          });
          const missing = form.data.allowedCallerNamespaces.filter(
            (id) => !existingNamespaceIds.includes(id),
          );
          if (missing.length > 0) {
            message.set({
              intent: 'error',
              title: translate('common.error-occurred'),
              text: translate('nexus.caller-namespaces-do-not-exist', {
                count: missing.length,
                namespaces: missing.join(', '),
              }),
            });
            cancel();
            return;
          }
        } catch (err) {
          message.set({
            intent: 'error',
            title: translate('nexus.caller-namespace-validation-failed'),
            text: err instanceof Error ? err.message : '',
          });
          cancel();
          return;
        }
      }

      await onSubmit?.(form.data);
    },
    onError: ({ result }) => {
      const error = result.error;
      let errorMessage = 'An error occurred';

      if (error instanceof Error) {
        errorMessage = error.message;
      } else if (typeof error === 'string') {
        errorMessage = error;
      } else if (error && typeof error === 'object') {
        // Use type narrowing to access unknown properties safely
        const errorObj = error as Record<string, unknown>;
        const message =
          typeof errorObj.message === 'string' ? errorObj.message : undefined;
        const errorProp =
          typeof errorObj.error === 'string' ? errorObj.error : undefined;
        const statusText =
          typeof errorObj.statusText === 'string'
            ? errorObj.statusText
            : undefined;
        const body = errorObj.body;

        errorMessage =
          message ||
          errorProp ||
          statusText ||
          (body ? JSON.stringify(body) : '') ||
          JSON.stringify(error);
      }

      message.set({
        intent: 'error',
        title: translate('common.error-occurred'),
        text: errorMessage,
      });
    },
  });

  const {
    form,
    errors,
    constraints,
    enhance,
    submitting,
    tainted,
    isTainted,
    message,
  } = superform;

  const callerNamespaces = $derived(
    callerNamespaceList.map((n) => ({
      value: n.namespace,
      label: n.namespace,
      description: callerNamespaceDescription?.({
        namespace: n.namespace,
        targetNamespace: $form.targetNamespace,
      }),
    })),
  );
</script>

<form
  class={merge('flex w-full flex-col gap-4 xl:w-1/2', className)}
  use:enhance
  novalidate
>
  {#snippet nameInput()}
    <div class="flex flex-col gap-2">
      <!-- The tooltip anchors to its wrapper, so the visible label sits outside
      it. The Input keeps its label for screen readers. -->
      {#if nameDisabled}
        <Label
          label={translate('nexus.endpoint-name')}
          required
          disabled
          aria-hidden="true"
        />
      {/if}
      <Tooltip
        text={translate('nexus.endpoint-name-not-editable')}
        hide={!nameDisabled}
        class="block w-full"
        top
      >
        <Input
          bind:value={$form.name}
          required
          disabled={nameDisabled}
          error={!!$errors.name?.[0]}
          hintText={$errors.name?.[0] || nameHintText}
          label={translate('nexus.endpoint-name')}
          labelHidden={nameDisabled}
          id="name"
          name="name"
          maxLength={200}
          placeholder={translate('nexus.endpoint-name-placeholder')}
          {...$constraints.name}
          {...nameDisabled ? { 'aria-describedby': 'name-not-editable' } : {}}
        />
      </Tooltip>
    </div>
    {#if nameDisabled}
      <span id="name-not-editable" class="sr-only">
        {translate('nexus.endpoint-name-not-editable')}
      </span>
    {/if}
  {/snippet}
  {#snippet fields()}
    {#if nameLeading}
      <div
        class="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,2fr)] sm:gap-x-2"
      >
        <div>
          {@render nameLeading()}
        </div>
        <span
          class="mt-6 hidden h-10 items-center text-2xl text-tertiary sm:flex"
          aria-hidden="true">/</span
        >
        <div class:opacity-50={fieldsInert} inert={fieldsInert}>
          {@render nameInput()}
        </div>
      </div>
    {:else}
      <div class:opacity-50={fieldsInert} inert={fieldsInert}>
        {@render nameInput()}
      </div>
    {/if}
    <div
      class="flex flex-col gap-4"
      class:opacity-50={fieldsInert}
      inert={fieldsInert}
    >
      <div class="flex flex-col gap-0">
        <p class="text-base text-primary">{translate('nexus.target')}</p>
        <p class="text-xs text-secondary">
          {translate('nexus.target-description')}
        </p>
      </div>
      <Combobox
        label={translate('nexus.target-namespace')}
        noResultsText={translate('common.no-results')}
        valid={!$errors.targetNamespace}
        error={$errors.targetNamespace?.[0] ||
          translate('nexus.target-namespace-required')}
        bind:value={$form.targetNamespace}
        required
        id="target-namespace"
        name="targetNamespace"
        placeholder={translate('nexus.select-namespace')}
        LeadingIcon={IconNamespaceSwitcher}
        options={targetNamespaceList}
        optionValueKey="namespace"
        minSize={32}
      />
      <Input
        bind:value={$form.taskQueue}
        required
        error={!!$errors.taskQueue?.[0]}
        hintText={$errors.taskQueue?.[0]}
        label={translate('common.task-queue')}
        id="task-queue"
        name="taskQueue"
        placeholder={translate('nexus.task-queue-placeholder')}
        {...$constraints.taskQueue}
      />
      <IsOssGuard {isCloud}>
        <div class="flex flex-col gap-0">
          <p class="text-base text-primary">
            {translate('nexus.access-policy')}
          </p>
          <p class="text-xs text-secondary">
            {translate('nexus.allowed-caller-namespaces-description')}
          </p>
        </div>
        <Combobox
          id="caller-namespace-filter-menu"
          name="allowedCallerNamespaces"
          multiselect
          displayChips={false}
          allowCustomValue
          required
          bind:value={$form.allowedCallerNamespaces}
          options={callerNamespaces}
          label={translate('nexus.allowed-caller-namespaces')}
          LeadingIcon={IconSearch}
          noResultsText={translate('common.no-results')}
          valid={!$errors.allowedCallerNamespaces}
          error={$errors.allowedCallerNamespaces?._errors?.[0] ||
            translate('nexus.caller-namespace-required')}
          placeholder={translate('nexus.select-namespaces')}
          optionValueKey="value"
          optionLabelKey="label"
          optionDescriptionKey="description"
        />
      </IsOssGuard>
      <div class="flex flex-col gap-2">
        <p class="text-sm font-medium">
          {translate('nexus.description-label')}
        </p>
        <MarkdownEditor bind:content={$form.descriptionString} />
        <p class="text-xs text-secondary">
          {translate('nexus.description-hint')}
        </p>
      </div>
      {@render afterDescription?.({
        targetNamespace: $form.targetNamespace,
        allowedCallerNamespaces: $form.allowedCallerNamespaces,
      })}
    </div>
  {/snippet}
  {#if card}
    <Card class="flex flex-col gap-4 p-5">
      {@render fields()}
    </Card>
  {:else}
    {@render fields()}
  {/if}
  <div class="flex w-full flex-col items-center gap-4 sm:flex-row">
    <Button
      type="submit"
      disabled={fieldsInert ||
        submitDisabled ||
        $submitting ||
        (endpoint && !isTainted($tainted))}
      loading={$submitting}
      class="max-sm:w-full"
      data-testid="nexus-form-submit-button"
    >
      {submitButtonText}
    </Button>
    {#if cancelHref}
      <Button
        variant="ghost"
        disabled={$submitting}
        href={cancelHref}
        class="max-sm:w-full"
        data-testid="nexus-form-cancel-button"
      >
        {translate('common.cancel')}
      </Button>
    {/if}
    {@render footer?.({ submitting: $submitting })}
  </div>
  <Message value={$message} />
</form>
