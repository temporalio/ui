<script lang="ts">
  import Option from './option.svelte';
  import Select from './select.svelte';

  let { usePortal = false, id = 'role' }: { usePortal?: boolean; id?: string } =
    $props();
  let value = $state('read');
</script>

<div data-testid="scroll-box" style="overflow: auto; height: 40px;">
  <Select {id} label="Role" bind:value {usePortal}>
    <Option value="admin">Admin</Option>
    <Option value="write">Write</Option>
    <Option value="read">Read</Option>
  </Select>
</div>
