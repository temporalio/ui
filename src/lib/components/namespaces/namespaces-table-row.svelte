<script lang="ts">
  import { twMerge } from 'tailwind-merge';

  import Copyable from '$lib/holocene/copyable/index.svelte';
  import Link from '$lib/holocene/link.svelte';
  import MenuButton from '$lib/holocene/menu/menu-button.svelte';
  import MenuContainer from '$lib/holocene/menu/menu-container.svelte';
  import MenuItem from '$lib/holocene/menu/menu-item.svelte';
  import Menu from '$lib/holocene/menu/menu.svelte';
  import { translate } from '$lib/i18n/translate';
  import { Badge, type BadgeColorScheme } from '$lib/io/badge';
  import { IconEllipsisVertical } from '$lib/io/icon';
  import type { ConfigurableTableHeader } from '$lib/stores/configurable-table-columns';
  import type { DescribeNamespaceResponse } from '$lib/types';
  import {
    COLUMN_WIDTH_CLAMP_CLASSES,
    columnWidthStyle,
  } from '$lib/utilities/column-width';
  import { fromSecondsToDaysOrHours } from '$lib/utilities/format-time';
  import {
    routeForNamespace,
    routeForWorkflows,
  } from '$lib/utilities/route-for';

  import { retentionInSeconds } from './namespace-columns';

  interface Props {
    namespace: DescribeNamespaceResponse;
    columns: ConfigurableTableHeader[];
  }

  let { namespace, columns }: Props = $props();

  const name = $derived(namespace.namespaceInfo?.name ?? '');
  const retention = $derived(retentionInSeconds(namespace));
  const activeCluster = $derived(
    namespace.replicationConfig?.activeClusterName,
  );
  const clusters = $derived(
    namespace.replicationConfig?.clusters
      ?.map(({ clusterName }) => clusterName)
      .filter((clusterName): clusterName is string => !!clusterName) ?? [],
  );

  const archivalColorScheme = (value: string): BadgeColorScheme =>
    value === 'Enabled' ? 'success' : 'neutral';
</script>

{#snippet empty()}
  <span class="text-secondary">--</span>
{/snippet}

<tr>
  {#each columns as { label, width } (label)}
    {@const widthStyle = columnWidthStyle(width)}
    {@const clampToWidth = width !== undefined && COLUMN_WIDTH_CLAMP_CLASSES}
    <td
      class={twMerge('py-1 text-left', clampToWidth)}
      style={widthStyle}
      data-testid="namespace-cell-{label}"
    >
      {#if label === 'Name'}
        <Copyable
          content={name}
          copyIconTitle={translate('common.copy-icon-title')}
          copySuccessIconTitle={translate('common.copy-success-icon-title')}
        >
          <Link href={routeForNamespace({ namespace: name })}>{name}</Link>
        </Copyable>
      {:else if label === 'Description'}
        {#if namespace.namespaceInfo?.description}
          <span class="break-words">{namespace.namespaceInfo.description}</span>
        {:else}
          {@render empty()}
        {/if}
      {:else if label === 'Owner'}
        {#if namespace.namespaceInfo?.ownerEmail}
          {namespace.namespaceInfo.ownerEmail}
        {:else}
          {@render empty()}
        {/if}
      {:else if label === 'Retention Period'}
        {#if retention !== undefined}
          {fromSecondsToDaysOrHours(retention)}
        {:else}
          {@render empty()}
        {/if}
      {:else if label === 'Global'}
        <Badge
          text={namespace.isGlobalNamespace
            ? translate('common.yes')
            : translate('common.no')}
          colorScheme={namespace.isGlobalNamespace ? 'success' : 'neutral'}
        />
      {:else if label === 'Clusters'}
        {#if clusters.length}
          {clusters
            .map((clusterName) =>
              clusterName === activeCluster && clusters.length > 1
                ? `${clusterName} (active)`
                : clusterName,
            )
            .join(', ')}
        {:else}
          {@render empty()}
        {/if}
      {:else if label === 'Active Cluster'}
        {#if activeCluster}
          {activeCluster}
        {:else}
          {@render empty()}
        {/if}
      {:else if label === 'History Archival' || label === 'Visibility Archival'}
        {@const archivalState = (
          label === 'History Archival'
            ? namespace.config?.historyArchivalState
            : namespace.config?.visibilityArchivalState
        )?.toString()}
        {#if archivalState}
          <Badge
            text={archivalState}
            colorScheme={archivalColorScheme(archivalState)}
          />
        {:else}
          {@render empty()}
        {/if}
      {:else if label === 'Failover Version'}
        {#if namespace.failoverVersion != null}
          <span class="font-mono">{namespace.failoverVersion.toString()}</span>
        {:else}
          {@render empty()}
        {/if}
      {:else if label === 'ID'}
        {#if namespace.namespaceInfo?.id}
          <Copyable
            content={namespace.namespaceInfo.id}
            copyIconTitle={translate('common.copy-icon-title')}
            copySuccessIconTitle={translate('common.copy-success-icon-title')}
          >
            <span class="font-mono">{namespace.namespaceInfo.id}</span>
          </Copyable>
        {:else}
          {@render empty()}
        {/if}
      {/if}
    </td>
  {/each}
  <td class="w-12 text-right">
    <MenuContainer>
      <MenuButton
        label={translate('namespaces.namespace-actions')}
        controls="namespace-actions-{name}"
        variant="ghost"
        size="xs"
        class="flex h-8 w-8 items-center justify-center"
        data-testid="namespace-actions-{name}"
      >
        <IconEllipsisVertical class="h-4 w-4" />
      </MenuButton>
      <Menu id="namespace-actions-{name}" position="right" usePortal>
        <MenuItem href={routeForNamespace({ namespace: name })}>
          {translate('namespaces.view-details')}
        </MenuItem>
        <MenuItem href={routeForWorkflows({ namespace: name })}>
          {translate('namespaces.view-workflows')}
        </MenuItem>
      </Menu>
    </MenuContainer>
  </td>
</tr>
