<!-- PROTOTYPE (throwaway, do not merge): "Headless vs styled baseline"
     wayfinder ticket. Three styling variants via ?variant=A|B|C. -->
<script lang="ts">
  import { page } from '$app/state';

  import { Button } from '$lib/io/button';
  import { IconInfo } from '$lib/io/icon';

  import { setStyling } from './context';
  import { toVariantKey, variants } from './recipes';

  import DebugPanel from './debug-panel.svelte';
  import PrototypeMenu from './prototype-menu.svelte';
  import PrototypePanel from './prototype-panel.svelte';
  import PrototypeSelect from './prototype-select.svelte';
  import PrototypeTooltip from './prototype-tooltip.svelte';
  import VariantSwitcher from './variant-switcher.svelte';

  const styling = $derived(
    variants[toVariantKey(page.url.searchParams.get('variant'))],
  );
  setStyling(() => styling);

  let panelOpen = $state(false);
  let refuseClose = $state(false);
  let status = $state('Running');
  let lastAction = $state('–');

  const rows = [
    { id: 'order-processing-8f2a', status: 'Running', type: 'OrderWorkflow' },
    { id: 'payment-retry-11c0', status: 'Failed', type: 'PaymentWorkflow' },
    { id: 'nightly-report-77de', status: 'Completed', type: 'ReportWorkflow' },
    { id: 'user-signup-03b9', status: 'Running', type: 'SignupWorkflow' },
  ];

  const statuses = [
    'Running',
    'Completed',
    'Failed',
    'Canceled',
    'Terminated',
    'Continued as new',
    'Timed out',
  ];
</script>

<div class="flex h-full min-h-[80vh] gap-0">
  <div class="flex min-w-0 grow flex-col gap-4 p-4">
    <header class="flex flex-col gap-1">
      <h1 class="text-xl font-medium">Popover prototype</h1>
      <p class="text-sm text-secondary">
        Throwaway. Try: open the filter panel, open Status, press Escape twice;
        pick a status (panel stays); hover the ⓘ inside the panel; click outside
        with Status open; tick "refuse close" and try to close the panel.
      </p>
    </header>

    <div class="flex flex-wrap items-center gap-3">
      <PrototypePanel label="Filter" bind:open={panelOpen} {refuseClose}>
        {#snippet children({ close })}
          <form
            class="flex flex-col gap-3"
            onsubmit={(event) => {
              event.preventDefault();
              close();
            }}
          >
            <div class="flex items-center gap-2">
              <h2 class="text-sm font-medium">Filter workflows</h2>
              <PrototypeTooltip
                content="Matches workflows whose status is the selected one"
              >
                {#snippet child({ props })}
                  <button
                    {...props}
                    type="button"
                    aria-label="About this filter"
                    class="text-secondary"
                  >
                    <IconInfo />
                  </button>
                {/snippet}
              </PrototypeTooltip>
            </div>
            <PrototypeSelect
              label="Status"
              options={statuses}
              bind:value={status}
            />
            <label class="flex flex-col gap-1 text-sm">
              <span class="font-medium">Workflow type</span>
              <input
                class="rounded border border-secondary bg-surface-primary px-2 py-1"
                placeholder="e.g. OrderWorkflow"
              />
            </label>
            <div class="flex justify-end gap-2">
              <Button colorScheme="tertiary" size="sm" onclick={close}>
                Cancel
              </Button>
              <Button size="sm" type="submit">Apply</Button>
            </div>
          </form>
        {/snippet}
      </PrototypePanel>

      <label class="flex items-center gap-2 text-sm">
        <input type="checkbox" bind:checked={refuseClose} />
        Panel is controlled and refuses close
      </label>
      <span class="text-sm text-secondary"
        >panelOpen: {panelOpen}, status: {status}, last action: {lastAction}</span
      >
    </div>

    <div class="overflow-auto rounded-lg border border-primary">
      <table class="w-full text-sm">
        <thead class="bg-surface-secondary text-left">
          <tr>
            <th class="px-3 py-2">
              <span class="inline-flex items-center gap-1">
                Status
                <PrototypeTooltip
                  content="Execution status reported by the server"
                  placement="right"
                >
                  {#snippet child({ props })}
                    <button
                      {...props}
                      type="button"
                      aria-label="About status"
                      class="text-secondary"
                    >
                      <IconInfo />
                    </button>
                  {/snippet}
                </PrototypeTooltip>
              </span>
            </th>
            <th class="px-3 py-2">Workflow ID</th>
            <th class="px-3 py-2">Type</th>
            <th class="w-12 px-3 py-2"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.id)}
            <tr class="border-t border-primary">
              <td class="px-3 py-2">{row.status}</td>
              <td class="px-3 py-2 font-mono">{row.id}</td>
              <td class="px-3 py-2">{row.type}</td>
              <td class="px-3 py-2">
                <PrototypeMenu
                  label="Actions for {row.id}"
                  tooltip="More actions"
                  items={[
                    {
                      label: 'Cancel',
                      onSelect: () => (lastAction = `Cancel ${row.id}`),
                    },
                    {
                      label: 'Terminate',
                      onSelect: () => (lastAction = `Terminate ${row.id}`),
                    },
                    {
                      label: 'Reset',
                      onSelect: () => (lastAction = `Reset ${row.id}`),
                    },
                  ]}
                />
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>

  <DebugPanel {styling} />
</div>

<VariantSwitcher />
