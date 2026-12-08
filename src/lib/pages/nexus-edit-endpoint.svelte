<script lang="ts">
  import type { Snippet } from 'svelte';

  import Button from '$lib/holocene/button.svelte';
  import Input from '$lib/holocene/input/input.svelte';
  import Modal from '$lib/holocene/modal.svelte';
  import { translate } from '$lib/i18n/translate';
  import NexusForm, {
    type CallerNamespaceDescriptionArgs,
    type CallerSelection,
    type NexusFormData,
    type ValidateNamespacesExist,
  } from '$lib/pages/nexus-form.svelte';
  import type { NexusEndpoint } from '$lib/types/nexus';

  type Props = {
    endpoint: NexusEndpoint;
    targetNamespaceList?: { namespace: string }[];
    callerNamespaceList?: { namespace: string }[];
    onUpdate: (formData: NexusFormData) => Promise<void>;
    onDelete: () => Promise<void>;
    loading?: boolean;
    isCloud?: boolean;
    nameRegexPattern?: RegExp;
    cancelHref?: string;
    validateNamespacesExist?: ValidateNamespacesExist;
    afterDescription?: Snippet<[CallerSelection]>;
    callerNamespaceDescription?: (
      args: CallerNamespaceDescriptionArgs,
    ) => string | undefined;
  };

  let {
    endpoint,
    targetNamespaceList = [],
    callerNamespaceList = [],
    onUpdate,
    onDelete,
    loading = false,
    isCloud = false,
    nameRegexPattern = /^[a-zA-Z][a-zA-Z0-9-]*[a-zA-Z0-9]$/,
    cancelHref = '/nexus',
    validateNamespacesExist,
    afterDescription,
    callerNamespaceDescription,
  }: Props = $props();

  let deleteConfirmationModalOpen = $state(false);
  let confirmDeleteInput = $state('');
</script>

<div class="flex flex-col gap-8">
  <div class="flex flex-col gap-1">
    <h1 data-testid="namespace-selector-title">
      {translate('nexus.edit-endpoint', { name: endpoint.spec?.name || '' })}
    </h1>
  </div>
  <NexusForm
    {endpoint}
    {nameRegexPattern}
    nameHintText=""
    {targetNamespaceList}
    {callerNamespaceList}
    {isCloud}
    {validateNamespacesExist}
    {afterDescription}
    {callerNamespaceDescription}
    {cancelHref}
    submitButtonText={translate('common.save')}
    onSubmit={onUpdate}
    nameDisabled
  >
    {#snippet footer({ submitting })}
      <div class="flex w-full grow justify-end">
        <Button
          variant="destructive"
          disabled={submitting}
          class="max-sm:w-full"
          onclick={() => (deleteConfirmationModalOpen = true)}
          data-testid="delete-endpoint-button"
        >
          {translate('common.delete')}
        </Button>
      </div>
    {/snippet}
  </NexusForm>
</div>
<Modal
  id="delete-endpoint-modal"
  bind:open={deleteConfirmationModalOpen}
  {loading}
  confirmType="destructive"
  confirmText={translate('common.delete')}
  cancelText={translate('common.cancel')}
  onConfirmModal={onDelete}
  onCancelModal={() => (deleteConfirmationModalOpen = false)}
  confirmDisabled={confirmDeleteInput !== endpoint.spec?.name}
>
  {#snippet titleSnippet()}
    <h3>{translate('nexus.delete-modal-title')}</h3>
  {/snippet}
  {#snippet content()}
    <div class="flex flex-col gap-4">
      <p>
        {translate('nexus.delete-modal-confirmation-preface')}
        <strong class="select-all">{endpoint.spec?.name || ''}</strong>?
        {translate('nexus.delete-modal-confirmation-postface')}
      </p>
      <p>
        {translate('nexus.type-confirm-preface')}
        <strong class="select-all">{endpoint.spec?.name || ''}</strong>
        {translate('nexus.type-confirm-postface')}
      </p>
      <Input
        id="delete-endpoint"
        labelHidden
        label={translate('nexus.delete-endpoint')}
        bind:value={confirmDeleteInput}
      />
    </div>
  {/snippet}
</Modal>
