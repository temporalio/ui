<script lang="ts" module>
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import type { ComponentProps } from 'svelte';

  import { IconCalendar, IconTable, IconTimeline } from '$lib/io/icon';

  import type { ButtonSize } from '../button';
  import usage from './button-radio-group.usage.md?raw';
  import type { ButtonRadioGroupColorScheme } from './context';

  import ButtonRadioGroup from './button-radio-group.svelte';
  import ButtonRadio from './button-radio.svelte';

  const colorSchemes: ButtonRadioGroupColorScheme[] = ['secondary', 'tertiary'];
  const sizes: ButtonSize[] = ['md', 'sm', 'xs'];
  const options = ['Option 1', 'Option 2', 'Option 3', 'Option 4'];

  const { Story } = defineMeta({
    title: 'Components/Button Radio Group',
    tags: ['autodocs'],
    component: ButtonRadioGroup,
    args: {
      colorScheme: 'secondary',
      size: 'md',
      roundness: 'base',
      disabled: false,
    },
    argTypes: {
      colorScheme: { control: 'select', options: colorSchemes },
      size: { control: 'select', options: sizes },
      roundness: {
        control: 'select',
        options: ['none', 'sm', 'base', 'lg', 'full'],
      },
      disabled: { control: 'boolean' },
      name: { control: 'text' },
      value: { control: false },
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
            'Picks one option from a set of joined buttons. Selecting an option has no immediate effect beyond changing the value.',
        },
        usage,
      },
      layout: 'padded',
    },
  });
</script>

<script lang="ts">
  let playgroundValue = $state('Option 1');
  let view = $state('table');
</script>

{#snippet template(args: ComponentProps<typeof ButtonRadioGroup>)}
  <div class="bg-background-primary p-6 text-primary">
    <ButtonRadioGroup
      {...args}
      aria-label="Options"
      bind:value={playgroundValue}
    >
      {#each options as option (option)}
        <ButtonRadio value={option}>{option}</ButtonRadio>
      {/each}
    </ButtonRadioGroup>
  </div>
{/snippet}

<Story tags={['!dev']} name="Playground" {template} />

<Story name="Color schemes and sizes">
  {#snippet template(args)}
    <div class="overflow-x-auto bg-background-primary p-6 text-primary">
      <table class="border-separate border-spacing-4">
        <caption class="text-left text-sm text-secondary">
          Button radio groups across all color schemes and sizes.
        </caption>
        <thead>
          <tr>
            <th scope="col" class="text-left text-xs text-secondary">Size</th>
            {#each colorSchemes as colorScheme (colorScheme)}
              <th scope="col" class="text-left text-xs text-secondary">
                {colorScheme}
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each sizes as size (size)}
            <tr>
              <th scope="row" class="text-left text-xs text-secondary"
                >{size}</th
              >
              {#each colorSchemes as colorScheme (colorScheme)}
                <td>
                  <ButtonRadioGroup
                    {...args}
                    {size}
                    {colorScheme}
                    value="Option 1"
                    aria-label={`${colorScheme} ${size} options`}
                  >
                    {#each options as option (option)}
                      <ButtonRadio value={option}>{option}</ButtonRadio>
                    {/each}
                  </ButtonRadioGroup>
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/snippet}
</Story>

<Story name="Icon only">
  {#snippet template(args)}
    <div class="flex flex-col gap-4 bg-background-primary p-6 text-primary">
      {#each colorSchemes as colorScheme (colorScheme)}
        <ButtonRadioGroup
          {...args}
          {colorScheme}
          aria-label="View"
          bind:value={view}
        >
          <ButtonRadio value="table" Icon={IconTable} aria-label="Table" />
          <ButtonRadio
            value="timeline"
            Icon={IconTimeline}
            aria-label="Timeline"
          />
          <ButtonRadio
            value="calendar"
            Icon={IconCalendar}
            aria-label="Calendar"
          />
        </ButtonRadioGroup>
      {/each}
    </div>
  {/snippet}
</Story>

<Story name="Disabled">
  {#snippet template(args)}
    <div class="flex flex-col gap-4 bg-background-primary p-6 text-primary">
      <ButtonRadioGroup
        {...args}
        disabled
        value="Option 1"
        aria-label="Disabled group"
      >
        {#each options as option (option)}
          <ButtonRadio value={option}>{option}</ButtonRadio>
        {/each}
      </ButtonRadioGroup>
      <ButtonRadioGroup {...args} value="Option 1" aria-label="Disabled option">
        {#each options as option (option)}
          <ButtonRadio value={option} disabled={option === 'Option 3'}
            >{option}</ButtonRadio
          >
        {/each}
      </ButtonRadioGroup>
    </div>
  {/snippet}
</Story>
