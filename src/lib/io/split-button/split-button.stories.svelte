<script lang="ts" module>
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import type { ComponentProps } from 'svelte';

  import { IconAdd, IconChevronDown } from '$lib/io/icon';

  import type { ButtonSize } from '../button';
  import type { SplitButtonColorScheme } from './context';
  import usage from './split-button.usage.md?raw';

  import SplitButtonButton from './split-button-button.svelte';
  import SplitButtonLink from './split-button-link.svelte';
  import SplitButton from './split-button.svelte';

  const colorSchemes: SplitButtonColorScheme[] = [
    'primary',
    'secondary',
    'tertiary',
  ];
  const sizes: ButtonSize[] = ['md', 'sm', 'xs'];

  const { Story } = defineMeta({
    title: 'Components/Split Button',
    tags: ['autodocs'],
    component: SplitButton,
    args: {
      colorScheme: 'primary',
      size: 'md',
      roundness: 'base',
    },
    argTypes: {
      colorScheme: { control: 'select', options: colorSchemes },
      size: { control: 'select', options: sizes },
      roundness: {
        control: 'select',
        options: ['none', 'sm', 'base', 'lg', 'full'],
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
            'Joins adjacent buttons, such as an action and its menu trigger. `SplitButtonButton` and `SplitButtonLink` always use the split button’s color scheme and size; plain `Button`s inside it, such as those in a menu, are unaffected.',
        },
        usage,
      },
      layout: 'padded',
    },
  });
</script>

{#snippet menuTrigger()}
  <SplitButtonButton
    TrailingIcon={IconChevronDown}
    aria-label="More create options"
  />
{/snippet}

{#snippet template(args: ComponentProps<typeof SplitButton>)}
  <div class="bg-background-primary p-6 text-primary">
    <SplitButton {...args}>
      <SplitButtonButton LeadingIcon={IconAdd}>Create</SplitButtonButton>
      {@render menuTrigger()}
    </SplitButton>
  </div>
{/snippet}

<Story tags={['!dev']} name="Playground" {template} />

<Story name="Color schemes and sizes">
  {#snippet template(args)}
    <div class="overflow-x-auto bg-background-primary p-6 text-primary">
      <table class="border-separate border-spacing-4">
        <caption class="text-left text-sm text-secondary">
          Split buttons across all color schemes and sizes.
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
                  <SplitButton {...args} {size} {colorScheme}>
                    <SplitButtonButton LeadingIcon={IconAdd}
                      >Create</SplitButtonButton
                    >
                    {@render menuTrigger()}
                  </SplitButton>
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/snippet}
</Story>

<Story name="Links">
  {#snippet template(args)}
    <div class="bg-background-primary p-6 text-primary">
      <SplitButton {...args}>
        <SplitButtonLink href="https://docs.temporal.io">Docs</SplitButtonLink>
        <SplitButtonButton
          TrailingIcon={IconChevronDown}
          aria-label="More docs links"
        />
      </SplitButton>
    </div>
  {/snippet}
</Story>
