<script lang="ts">
  import ConfigurableTableHeadersDrawer from '$lib/holocene/table/configurable-table-headers-drawer.svelte';
  import type { ConfigurableTableHeadersModel } from '$lib/holocene/table/configurable-table-headers-model';
  import { translate } from '$lib/i18n/translate';
  import {
    addColumn,
    availableNamespaceColumns,
    moveColumn,
    NAMESPACES_TABLE_KEY,
    namespacesTableColumns,
    removeColumn,
    TABLE_TYPE,
  } from '$lib/stores/configurable-table-columns';

  import { namespaceColumnLabel } from './namespace-columns';

  interface Props {
    open: boolean;
  }

  let { open = $bindable() }: Props = $props();

  const model: ConfigurableTableHeadersModel = $derived({
    inView: $namespacesTableColumns.map(({ label }) => ({
      id: label,
      label: namespaceColumnLabel(label),
    })),
    available: $availableNamespaceColumns.map(({ label }) => ({
      id: label,
      label: namespaceColumnLabel(label),
    })),
    onAdd: (id) => addColumn(id, NAMESPACES_TABLE_KEY, TABLE_TYPE.NAMESPACES),
    onRemove: (id) =>
      removeColumn(id, NAMESPACES_TABLE_KEY, TABLE_TYPE.NAMESPACES),
    onMove: (from, to) =>
      moveColumn(from, to, NAMESPACES_TABLE_KEY, TABLE_TYPE.NAMESPACES),
  });
</script>

<ConfigurableTableHeadersDrawer
  bind:open
  {model}
  title={translate('namespaces.namespaces-table')}
  id="namespaces-table-configuration-drawer"
/>
