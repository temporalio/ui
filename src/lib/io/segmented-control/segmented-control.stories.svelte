<script lang="ts" module>
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect } from 'storybook/test';
  import type { ComponentProps } from 'svelte';

  import { IconAdd } from '$lib/io/icon';

  import usage from './segmented-control.usage.md?raw';

  import SegmentLink from './segment-link.svelte';
  import Segment from './segment.svelte';
  import SegmentedControl from './segmented-control.svelte';

  const states = ['default', 'hover', 'focus', 'disabled'];

  const { Story } = defineMeta({
    title: 'Components/Segmented Control',
    tags: ['autodocs'],
    component: Segment,
    args: {
      selected: false,
      disabled: false,
      isLoading: false,
      count: 0,
    },
    argTypes: {
      selected: { control: 'boolean' },
      disabled: {
        control: 'boolean',
        table: {
          category: 'properties',
          type: { summary: 'boolean' },
          defaultValue: { summary: 'false' },
        },
      },
      isLoading: { control: 'boolean' },
      count: { control: 'number' },
      Icon: {
        control: 'select',
        options: ['None', 'Add'],
        mapping: { None: undefined, Add: IconAdd },
      },
      children: {
        control: false,
        table: { category: 'properties', type: { summary: 'Snippet' } },
      },
      class: { table: { disable: true } },
    },
    parameters: {
      docs: {
        group: 'Actions and navigation',
        description: {
          component:
            'A compact group of related actions or navigation destinations.',
        },
        usage,
      },
      layout: 'padded',
    },
  });
</script>

<script lang="ts">
  let selectedSegment = $state('first');
  let currentPage = $state('history');
</script>

{#snippet template(args: ComponentProps<typeof Segment>)}
  <div class="text-primary">
    <SegmentedControl>
      <Segment {...args}>Segment</Segment>
    </SegmentedControl>
  </div>
{/snippet}

<Story tags={['!dev']} name="Playground" {template} />

<Story name="Default">
  {#snippet template()}
    <div class="text-primary">
      <SegmentedControl aria-label="Segments">
        {#each ['first', 'second', 'third'] as segment (segment)}
          <Segment
            selected={selectedSegment === segment}
            count={0}
            onclick={() => (selectedSegment = segment)}>Segment</Segment
          >
        {/each}
      </SegmentedControl>
    </div>
  {/snippet}
</Story>

<Story name="States">
  {#snippet template()}
    <div class="overflow-x-auto text-primary">
      <table class="border-separate border-spacing-4">
        <thead>
          <tr>
            <th scope="col" class="text-left text-xs text-secondary"></th>
            {#each states as state (state)}
              <th scope="col" class="text-left text-xs text-secondary">
                {state}
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each [false, true] as selected (selected)}
            <tr>
              <th scope="row" class="text-left text-xs text-secondary">
                {selected ? 'selected' : 'unselected'}
              </th>
              {#each states as state (state)}
                <td>
                  <SegmentedControl>
                    <Segment
                      {selected}
                      data-state={state}
                      disabled={state === 'disabled'}
                      count={4}>Segment</Segment
                    >
                  </SegmentedControl>
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/snippet}
</Story>

<Story name="Variants">
  {#snippet template()}
    <div class="text-primary">
      <SegmentedControl>
        <Segment selected>Text only</Segment>
        <Segment count={12}>With count</Segment>
        <Segment Icon={IconAdd}>With icon</Segment>
        <Segment isLoading>Loading</Segment>
        <Segment disabled count={0}>Disabled</Segment>
      </SegmentedControl>
    </div>
  {/snippet}
</Story>

<Story
  name="Navigation"
  play={async ({ canvas, userEvent }) => {
    const history = canvas.getByRole('link', { name: /history/ });
    const workers = canvas.getByRole('link', { name: /workers/ });
    const relationships = canvas.getByRole('link', { name: /relationships/ });

    await expect(history).toHaveAttribute('aria-current', 'page');

    await userEvent.click(workers);
    await expect(workers).toHaveAttribute('aria-current', 'page');
    await expect(history).not.toHaveAttribute('aria-current');

    await userEvent.tab();
    await expect(relationships).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(relationships).toHaveAttribute('aria-current', 'page');
    await expect(workers).not.toHaveAttribute('aria-current');
  }}
>
  {#snippet template()}
    <div class="text-primary">
      <SegmentedControl element="nav" aria-label="Workflow pages">
        {#each [{ page: 'history', count: 12 }, { page: 'workers', count: 2 }, { page: 'relationships', count: 0 }] as { page, count } (page)}
          <SegmentLink
            href={`#${page}`}
            selected={currentPage === page}
            {count}
            onclick={(event) => {
              event.preventDefault();
              currentPage = page;
            }}>{page}</SegmentLink
          >
        {/each}
      </SegmentedControl>
    </div>
  {/snippet}
</Story>
