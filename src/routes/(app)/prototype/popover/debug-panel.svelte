<!-- PROTOTYPE (throwaway, do not merge) -->
<script lang="ts">
  import type { Shape, StylingVariant } from './recipes';

  import { debug } from './popover-state.svelte';

  let { styling }: { styling: StylingVariant } = $props();

  const shapes: Shape[] = ['tooltip', 'menu', 'panel', 'listbox'];
</script>

<aside
  class="border-fuchsia-500 bg-black/5 flex w-[28rem] shrink-0 flex-col gap-4 overflow-auto border-l-2 border-dashed p-3 font-mono text-xs"
>
  <section>
    <h2 class="text-fuchsia-600 font-bold">Styling: {styling.name}</h2>
    <p class="mt-1">{styling.summary}</p>
    {#if styling.shared}
      <p class="mt-2"><b>shared:</b> {styling.shared}</p>
    {/if}
    <dl class="mt-2 flex flex-col gap-1">
      {#each shapes as shape (shape)}
        <div>
          <dt class="font-bold">{shape}</dt>
          <dd>{styling.written[shape]}</dd>
        </div>
      {/each}
    </dl>
  </section>

  <section>
    <h2 class="text-fuchsia-600 font-bold">Popovers</h2>
    <table class="mt-1 w-full">
      <thead>
        <tr class="text-left">
          <th>label</th>
          <th>open</th>
          <th>shown</th>
          <th>parent</th>
        </tr>
      </thead>
      <tbody>
        {#each debug.registry as state (state)}
          <tr class:font-bold={state.isShown}>
            <td>{state.label}{state.isLayer ? '' : ' (not a layer)'}</td>
            <td>{state.open}</td>
            <td>{state.isShown}</td>
            <td>{state.parent?.label ?? '–'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </section>

  <section>
    <h2 class="text-fuchsia-600 font-bold">onOpenChange log (newest first)</h2>
    <ol class="mt-1 flex flex-col gap-0.5">
      {#each debug.events as event, index (index)}
        <li>
          {event.time}
          {event.label} → {event.requested ? 'open' : 'close'} ({event.reason}):
          <span class:text-red-600={event.outcome !== 'applied'}
            >{event.outcome}</span
          >
        </li>
      {/each}
    </ol>
  </section>
</aside>
