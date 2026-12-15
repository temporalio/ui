<script lang="ts">
  import { page } from '$app/state';

  import { getServerNotice } from '$lib/utilities/upgrade-notice';

  import UpgradeSticker from './upgrade-sticker.svelte';

  const notice = $derived(
    getServerNotice(page.data?.cluster, page.data?.settings),
  );
</script>

{#if notice}
  <UpgradeSticker {notice} />
{/if}
