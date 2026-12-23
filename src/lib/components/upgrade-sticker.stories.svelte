<script lang="ts" module>
  import { defineMeta } from '@storybook/addon-svelte-csf';

  import {
    noticeHref,
    UPGRADE_DISTRIBUTIONS,
    type UpgradeDistribution,
    type VersionNotice,
  } from '$lib/utilities/upgrade-notice';

  import UpgradeSticker from './upgrade-sticker.svelte';

  type Args = {
    distribution: UpgradeDistribution;
    current: string;
    recommended: string;
    severity: VersionNotice['severity'];
    message: string;
    navOpen: boolean;
  };

  const { Story } = defineMeta({
    title: 'Application/Upgrade Sticker',
    component: UpgradeSticker,
    args: {
      distribution: 'docker',
      current: '1.29.1',
      recommended: '1.30.2',
      severity: 'low',
      message: 'A new release is available!',
      navOpen: true,
    },
    argTypes: {
      distribution: { control: 'select', options: UPGRADE_DISTRIBUTIONS },
      current: { control: 'text' },
      recommended: { control: 'text' },
      severity: { control: 'select', options: ['low', 'high'] },
      message: { control: 'text' },
      navOpen: { control: 'boolean' },
    },
    render: template,
  });
</script>

{#snippet template({
  distribution,
  current,
  recommended,
  severity,
  message,
  navOpen,
}: Args)}
  {@const notice = {
    product: 'temporal-server' as const,
    current,
    recommended,
    severity,
    message,
    href: noticeHref('temporal-server', distribution, recommended),
  }}
  <div
    class="group flex h-80 flex-col justify-end border-r border-primary bg-surface-primary px-2 py-4"
    class:w-64={navOpen}
    class:w-12={!navOpen}
    data-nav={navOpen ? 'open' : 'closed'}
  >
    <div class="relative">
      <p class="flex h-10 items-center px-2 group-data-[nav=closed]:hidden">
        Feedback
      </p>
      <p class="py-3 text-center text-[0.6rem] text-secondary">2.54.1</p>
      <UpgradeSticker {notice} />
    </div>
  </div>
{/snippet}

<Story name="Server" />

<Story
  name="Critical"
  args={{
    recommended: '1.29.2',
    severity: 'high',
    message: 'Critical bug fixed in 1.29.2',
  }}
/>

<Story name="Collapsed Nav" args={{ navOpen: false }} />

<Story
  name="Collapsed Nav Critical"
  args={{ navOpen: false, recommended: '1.29.2', severity: 'high' }}
/>
