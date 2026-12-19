<script lang="ts">
  import { onMount } from 'svelte';

  import { page } from '$app/state';

  import type { PageData } from './$types';

  import {
    DetailList,
    DetailListColumn,
    DetailListLabel,
    DetailListTextValue,
    DetailListValue,
  } from '$lib/components/detail-list';
  import { retentionInSeconds } from '$lib/components/namespaces/namespace-columns';
  import PageTitle from '$lib/components/page-title.svelte';
  import Copyable from '$lib/holocene/copyable/index.svelte';
  import { translate } from '$lib/i18n/translate';
  import { Badge, type BadgeColorScheme } from '$lib/io/badge';
  import { BadgeCount } from '$lib/io/badge-count';
  import { Card } from '$lib/io/card';
  import { lastUsedNamespace } from '$lib/stores/namespaces';
  import {
    customSearchAttributes,
    internalSearchAttributes,
  } from '$lib/stores/search-attributes';
  import { settings } from '$lib/stores/settings';
  import { temporalVersion, uiVersion } from '$lib/stores/versions';
  import { fromSecondsToDaysOrHours } from '$lib/utilities/format-time';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();

  const namespace = $derived(data.namespace);
  const clusters = $derived(data.clusters);
  const name = $derived(namespace?.namespaceInfo?.name ?? '');
  const id = $derived(namespace?.namespaceInfo?.id ?? '');
  const retention = $derived.by(() => {
    const seconds = namespace ? retentionInSeconds(namespace) : undefined;
    return seconds ? fromSecondsToDaysOrHours(seconds) : '';
  });
  const historyArchival = $derived(
    namespace?.config?.historyArchivalState?.toString() ?? '',
  );
  const visibilityArchival = $derived(
    namespace?.config?.visibilityArchivalState?.toString() ?? '',
  );
  const pauseEnabled = $derived(
    !!page.data.namespace.namespaceInfo?.capabilities?.workflowPause,
  );
  const sortedAttributes = (attributes: Record<string, string>) =>
    Object.entries(attributes).sort(([a], [b]) => a.localeCompare(b));
  const customAttributes = $derived(sortedAttributes($customSearchAttributes));
  const systemAttributes = $derived(
    sortedAttributes($internalSearchAttributes),
  );

  const archivalColorScheme = (value: string): BadgeColorScheme =>
    value === 'Enabled' ? 'success' : 'neutral';

  const clientActions = $derived.by(() => {
    const writeActionsDisabled = !!$settings.disableWriteActions;
    const actions = [
      {
        label: translate('namespaces.start-workflow'),
        disabled: $settings.startWorkflowDisabled,
      },
      {
        label: translate('namespaces.signal-workflow'),
        disabled: $settings.workflowSignalDisabled,
      },
      {
        label: translate('namespaces.update-workflow'),
        disabled: $settings.workflowUpdateDisabled,
      },
      {
        label: translate('workflows.cancel-modal-title'),
        disabled: $settings.workflowCancelDisabled,
      },
      {
        label: translate('workflows.terminate-modal-title'),
        disabled: $settings.workflowTerminateDisabled,
      },
      {
        label: translate('workflows.reset-modal-title'),
        disabled: $settings.workflowResetDisabled,
      },
      ...(pauseEnabled
        ? [
            {
              label: translate('workflows.pause-workflow'),
              disabled: $settings.workflowPauseDisabled,
            },
          ]
        : []),
      {
        label: translate('namespaces.batch-actions'),
        disabled: $settings.batchActionsDisabled,
      },
      {
        label: translate('namespaces.activity-commands'),
        disabled: $settings.activityCommandsDisabled,
      },
    ];

    return [
      {
        label: translate('namespaces.write-actions'),
        disabled: writeActionsDisabled,
      },
      ...actions.map(({ label, disabled }) => ({
        label,
        disabled: writeActionsDisabled || !!disabled,
      })),
    ];
  });

  const enabledClientActions = $derived(
    clientActions.filter(({ disabled }) => !disabled).length,
  );

  onMount(() => {
    $lastUsedNamespace = namespace?.namespaceInfo?.name;
  });
</script>

<PageTitle
  title={`${translate('namespaces.namespace')} | ${name}`}
  url={page.url.href}
/>

<header class="flex flex-col gap-4">
  <div class="flex flex-col gap-2">
    <div class="flex flex-wrap items-center gap-2">
      <Copyable
        content={name}
        visible
        copyIconTitle={translate('common.copy-icon-title')}
        copySuccessIconTitle={translate('common.copy-success-icon-title')}
      >
        <h1 data-testid="namespace-title" class="leading-7">{name}</h1>
      </Copyable>
    </div>
    {#if namespace?.namespaceInfo?.description}
      <p data-testid="namespace-description" class="text-secondary">
        {namespace.namespaceInfo.description}
      </p>
    {/if}
  </div>

  <DetailList aria-label={translate('common.details')} rowCount={4}>
    <DetailListLabel>{translate('common.id')}</DetailListLabel>
    <DetailListTextValue
      copyable={!!id}
      copyableText={id}
      text={id || translate('common.unknown')}
    />

    <DetailListLabel>{translate('namespaces.owner')}</DetailListLabel>
    <DetailListTextValue
      text={namespace?.namespaceInfo?.ownerEmail || translate('common.unknown')}
    />

    <DetailListLabel>{translate('namespaces.retention-period')}</DetailListLabel
    >
    <DetailListTextValue text={retention || translate('common.unknown')} />

    <DetailListLabel>{translate('namespaces.global')}</DetailListLabel>
    <DetailListValue class="items-center">
      <Badge
        size="sm"
        colorScheme={namespace?.isGlobalNamespace ? 'success' : 'neutral'}
        text={namespace?.isGlobalNamespace
          ? translate('common.yes')
          : translate('common.no')}
      />
    </DetailListValue>

    <DetailListColumn>
      <DetailListLabel>{translate('namespaces.clusters')}</DetailListLabel>
      <DetailListTextValue text={clusters} hasNumber={false} />

      <DetailListLabel
        >{translate('namespaces.failover-version')}</DetailListLabel
      >
      <DetailListTextValue
        text={namespace?.failoverVersion?.toString() || '-'}
      />

      <DetailListLabel
        >{translate('namespaces.history-archival')}</DetailListLabel
      >
      <DetailListValue class="items-center">
        <Badge
          size="sm"
          colorScheme={archivalColorScheme(historyArchival)}
          text={historyArchival || translate('common.unknown')}
        />
      </DetailListValue>

      <DetailListLabel
        >{translate('namespaces.visibility-archival')}</DetailListLabel
      >
      <DetailListValue class="items-center">
        <Badge
          size="sm"
          colorScheme={archivalColorScheme(visibilityArchival)}
          text={visibilityArchival || translate('common.unknown')}
        />
      </DetailListValue>
    </DetailListColumn>

    <DetailListColumn>
      <DetailListLabel
        >{translate('namespaces.temporal-server-version')}</DetailListLabel
      >
      <DetailListTextValue
        copyable={!!$temporalVersion}
        text={$temporalVersion || translate('common.unknown')}
      />

      <DetailListLabel
        >{translate('namespaces.temporal-ui-version')}</DetailListLabel
      >
      <DetailListTextValue
        copyable={!!$uiVersion}
        text={$uiVersion || translate('common.unknown')}
      />
    </DetailListColumn>
  </DetailList>
</header>

{#snippet searchAttributesTable(
  attributes: [string, string][],
  caption: string,
  emptyText: string,
)}
  {#if attributes.length}
    <table class="w-full text-sm">
      <caption class="sr-only">{caption}</caption>
      <thead>
        <tr class="border-b border-primary text-secondary">
          <th class="py-1 text-left font-normal"
            >{translate('namespaces.attribute')}</th
          >
          <th class="py-1 text-right font-normal">{translate('common.type')}</th
          >
        </tr>
      </thead>
      <tbody class="text-primary">
        {#each attributes as [key, type] (key)}
          <tr>
            <td class="break-all py-1 pr-2">{key}</td>
            <td class="py-1 text-right">{type}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="text-sm">{emptyText}</p>
  {/if}
{/snippet}

<div
  class="grid grid-cols-[minmax(0,36rem)] items-start gap-4 lg:grid-cols-[repeat(2,minmax(0,36rem))]"
>
  <div class="flex min-w-0 flex-col gap-4">
    <Card headingLevel={2} data-testid="namespace-client-actions">
      {#snippet title()}
        {translate('namespaces.client-actions')}
        <BadgeCount
          value={enabledClientActions}
          total={clientActions.length}
          size="sm"
        />
      {/snippet}
      {#snippet description()}
        <table class="w-full text-sm">
          <caption class="sr-only"
            >{translate('namespaces.client-actions')}</caption
          >
          <thead>
            <tr class="border-b border-primary text-secondary">
              <th class="py-1 text-left font-normal"
                >{translate('namespaces.action')}</th
              >
              <th class="py-1 text-right font-normal"
                >{translate('common.status')}</th
              >
            </tr>
          </thead>
          <tbody class="text-primary">
            {#each clientActions as { label, disabled } (label)}
              <tr>
                <td class="py-1 pr-2">{label}</td>
                <td class="py-1 text-right">
                  <Badge
                    size="sm"
                    colorScheme={disabled ? 'neutral' : 'success'}
                    text={disabled
                      ? translate('common.disabled')
                      : translate('common.enabled')}
                  />
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/snippet}
    </Card>

    <Card headingLevel={2} data-testid="namespace-custom-search-attributes">
      {#snippet title()}
        {translate('events.custom-search-attributes')}
        <BadgeCount value={customAttributes.length} size="sm" />
      {/snippet}
      {#snippet description()}
        {@render searchAttributesTable(
          customAttributes,
          translate('events.custom-search-attributes'),
          translate('events.no-custom-search-attributes'),
        )}
      {/snippet}
    </Card>
  </div>
  <Card headingLevel={2} data-testid="namespace-system-search-attributes">
    {#snippet title()}
      {translate('namespaces.system-search-attributes')}
      <BadgeCount value={systemAttributes.length} size="sm" />
    {/snippet}
    {#snippet description()}
      {@render searchAttributesTable(
        systemAttributes,
        translate('namespaces.system-search-attributes'),
        translate('namespaces.no-system-search-attributes'),
      )}
    {/snippet}
  </Card>
</div>
