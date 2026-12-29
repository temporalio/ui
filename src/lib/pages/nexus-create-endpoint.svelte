<script lang="ts">
  import type { Snippet } from 'svelte';

  import { translate } from '$lib/i18n/translate';
  import NexusForm, {
    type CallerNamespaceDescriptionArgs,
    type CallerSelection,
    type NexusFormData,
    type ValidateNamespacesExist,
  } from '$lib/pages/nexus-form.svelte';

  type Props = {
    onCreate: (formData: NexusFormData) => Promise<void>;
    targetNamespaceList?: { namespace: string }[];
    callerNamespaceList?: { namespace: string }[];
    isCloud?: boolean;
    nameRegexPattern?: RegExp;
    nameHintText?: string;
    cancelHref?: string;
    validateNamespacesExist?: ValidateNamespacesExist;
    nameLeading?: Snippet;
    afterDescription?: Snippet<[CallerSelection]>;
    callerNamespaceDescription?: (
      args: CallerNamespaceDescriptionArgs,
    ) => string | undefined;
    fieldsInert?: boolean;
    submitDisabled?: boolean;
    class?: string;
    card?: boolean;
    submitButtonText?: string;
  };

  let {
    onCreate,
    targetNamespaceList = [],
    callerNamespaceList = [],
    isCloud = false,
    nameRegexPattern = /^[a-zA-Z][a-zA-Z0-9-]*[a-zA-Z0-9]$/,
    nameHintText = undefined,
    cancelHref = '/nexus',
    validateNamespacesExist,
    nameLeading,
    afterDescription,
    callerNamespaceDescription,
    fieldsInert = false,
    submitDisabled = false,
    class: className = '',
    card = false,
    submitButtonText = translate('nexus.create-endpoint'),
  }: Props = $props();
</script>

<div class="flex w-full flex-col gap-8">
  <NexusForm
    {nameRegexPattern}
    {nameHintText}
    {targetNamespaceList}
    {callerNamespaceList}
    {isCloud}
    {validateNamespacesExist}
    {nameLeading}
    {afterDescription}
    {callerNamespaceDescription}
    {fieldsInert}
    {submitDisabled}
    class={className}
    {cancelHref}
    {card}
    {submitButtonText}
    onSubmit={onCreate}
  />
</div>
