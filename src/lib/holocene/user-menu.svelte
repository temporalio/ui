<script lang="ts">
  import { appPalette } from '$lib/components/app-palette/app-palette-state.svelte';
  import DarkModeMenu from '$lib/components/dark-mode-menu.svelte';
  import {
    Menu,
    MenuButton,
    MenuContainer,
    MenuItem,
  } from '$lib/holocene/menu';
  import { translate } from '$lib/i18n/translate';
  import { IconAstronaut, IconKeyboard, IconLogout } from '$lib/io/icon';
  import { authUser, authUserDisplayName } from '$lib/stores/auth-user';
  import ziggy from '$lib/vendor/ziggy-full-face.png';

  import MenuDivider from './menu/menu-divider.svelte';

  interface Props {
    logout: () => void;
  }

  let { logout }: Props = $props();

  let showProfilePic = $state(true);

  function fixImage() {
    showProfilePic = false;
  }
</script>

<MenuContainer>
  <MenuButton
    variant="ghost"
    hasIndicator
    data-testid="user-menu-trigger"
    controls="user-menu"
  >
    {#if $authUser.accessToken}
      <img
        src={$authUser?.picture}
        alt={$authUser?.profile ?? translate('common.user-profile')}
        class="h-[24px] w-[24px] cursor-pointer"
        onerror={fixImage}
        class:hidden={!showProfilePic}
      />
      <div
        class="aspect-square h-full w-[24px] bg-blue-5 p-0.5 text-primary dark:bg-blue-12"
        class:hidden={showProfilePic}
      >
        {#if $authUserDisplayName}
          <div class="text-center text-sm uppercase">
            {$authUserDisplayName.charAt(0)}
          </div>
        {/if}
      </div>
    {:else}
      <img
        src={ziggy}
        alt={translate('common.user-profile')}
        class="h-[24px] w-[24px]"
      />
    {/if}
  </MenuButton>
  <Menu id="user-menu" position="right" class="w-60">
    {#if $authUser.accessToken}
      <MenuItem hoverable={false}>
        <div class="flex items-center justify-start gap-4">
          <IconAstronaut />
          <p>{$authUserDisplayName}</p>
        </div>
      </MenuItem>
      <MenuItem onclick={logout}>
        <div class="flex items-center justify-start gap-4">
          <IconLogout />
          {translate('common.log-out')}
        </div>
      </MenuItem>
      <MenuDivider />
    {:else}
      <MenuItem disabled>Anonymous Tardigrade</MenuItem>
      <MenuDivider />
    {/if}
    {#if appPalette.available}
      <MenuItem onclick={() => (appPalette.open = true)}>
        <div class="flex w-full items-center justify-start gap-4">
          <IconKeyboard />
          {translate('palette.label')}
          {#if appPalette.shortcutLabel}
            <kbd class="ml-auto font-mono text-xs text-secondary"
              >{appPalette.shortcutLabel}</kbd
            >
          {/if}
        </div>
      </MenuItem>
      <MenuDivider />
    {/if}
    <li
      role="none"
      class="m-1 flex items-center justify-between gap-2 border border-transparent px-3 py-2 text-sm text-primary"
    >
      {translate('common.theme')}
      <DarkModeMenu />
    </li>
    <MenuDivider />
    <MenuItem
      hoverable={false}
      class="text-tertiary"
      newTab
      href="https://t.mp/slack"
    >
      {translate('common.slack-community')}
    </MenuItem>
    <MenuItem
      hoverable={false}
      class="text-tertiary"
      newTab
      href="https://community.temporal.io/"
    >
      {translate('common.community-forum')}
    </MenuItem>
    <MenuItem
      hoverable={false}
      class="text-tertiary"
      newTab
      href="https://temporal.io/change-log"
    >
      {translate('common.change-log')}
    </MenuItem>
  </Menu>
</MenuContainer>
