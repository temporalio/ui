<script lang="ts">
  import type { Snippet } from 'svelte';

  import { afterNavigate, goto } from '$app/navigation';
  import { page, updated } from '$app/state';

  import BottomNavigation from '$lib/components/bottom-nav.svelte';
  import DataEncoderSettings from '$lib/components/data-encoder-settings.svelte';
  import EnvironmentBanner from '$lib/components/environment-banner.svelte';
  import ExtensionSlot from '$lib/components/extensions/extension-slot.svelte';
  import NamespacePicker from '$lib/components/namespace-picker.svelte';
  import NewsFeedWidget from '$lib/components/news-feed/news-feed-widget.svelte';
  import SideNavigation from '$lib/components/side-nav.svelte';
  import SkipNavigation from '$lib/components/skip-nav.svelte';
  import TopNavigation from '$lib/components/top-nav.svelte';
  import UpgradeNotice from '$lib/components/upgrade-notice.svelte';
  import ErrorBoundary from '$lib/holocene/error-boundary.svelte';
  import MainContentContainer from '$lib/holocene/main-content-container.svelte';
  import NavigationItem from '$lib/holocene/navigation/navigation-item.svelte';
  import Toaster from '$lib/holocene/toaster.svelte';
  import UserMenuMobile from '$lib/holocene/user-menu-mobile.svelte';
  import UserMenu from '$lib/holocene/user-menu.svelte';
  import { translate } from '$lib/i18n/translate';
  import {
    IconAgent,
    IconArchive,
    IconBook,
    IconFeedback,
    IconImport,
    IconSupport,
    IconTemporalActivity,
    IconTemporalBatch,
    IconTemporalNamespaces,
    IconTemporalNexus,
    IconTemporalSchedules,
    IconTemporalWorker,
    IconTemporalWorkflow,
  } from '$lib/io/icon';
  import { authUser, logout as logoutAuthUser } from '$lib/stores/auth-user';
  import { inProgressBatchOperation } from '$lib/stores/batch-operations';
  import { initializeWorkflowColumnDefaults } from '$lib/stores/configurable-table-columns';
  import {
    lastUsedNamespace,
    namespaces,
    namespacesLoading,
  } from '$lib/stores/namespaces';
  import { initializeNavDefaults } from '$lib/stores/nav-open';
  import { toaster } from '$lib/stores/toaster';
  import { temporalVersion } from '$lib/stores/versions';
  import { type NamespaceListItem, type NavLinkItem } from '$lib/types/global';
  import { setCoreContext } from '$lib/utilities/core-context';
  import DarkMode from '$lib/utilities/dark-mode';
  import { useDarkMode } from '$lib/utilities/dark-mode';
  import { namespaceCapabilityState } from '$lib/utilities/namespace-capabilities';
  import {
    routeForAgents,
    routeForArchivalWorkflows,
    routeForBatchOperations,
    routeForCatalog,
    routeForEventHistoryImport,
    routeForNamespaces,
    routeForNexus,
    routeForSchedules,
    routeForStandaloneActivities,
    routeForStandaloneNexusOperations,
    routeForWorkerDeployments,
    routeForWorkers,
    routeForWorkflows,
  } from '$lib/utilities/route-for';
  import { serverMeetsMinimumVersion } from '$lib/utilities/version-check';

  import type { DescribeNamespaceResponse as Namespace } from '$types';

  interface Props {
    children: Snippet;
  }

  let { children }: Props = $props();

  const banner = $derived(page.data?.settings?.banner);

  initializeNavDefaults(page.data?.settings?.navCollapsedByDefault);
  initializeWorkflowColumnDefaults(page.data?.settings?.defaultWorkflowColumns);

  let isCloud = $derived(page.data?.settings?.runtimeEnvironment?.isCloud);
  let newsFeedClusterId = $derived(page.data?.cluster?.clusterId ?? '');
  let showNewsFeed = $derived(
    !isCloud && !page.data?.settings?.disableNewsFetch && !!newsFeedClusterId,
  );
  let activeNamespaceName = $derived(
    page.params?.namespace ?? $lastUsedNamespace,
  );
  let namespaceNames = $derived(
    isCloud || (!$namespacesLoading && !$namespaces.length)
      ? [page.params.namespace].filter(Boolean)
      : $namespaces.map(
          (namespace: Namespace) => namespace?.namespaceInfo?.name as string,
        ),
  );
  let namespaceList: NamespaceListItem[] = $derived(
    namespaceNames.map((namespace: string) => {
      const getHref = (namespace: string) =>
        isCloud ? routeForWorkflows({ namespace }) : getCurrentHref(namespace);
      return {
        namespace,
        onClick: (namespace: string) => {
          $lastUsedNamespace = namespace;
          goto(getHref(namespace));
        },
      };
    }),
  );

  const nexusOperationsLinkHidden = $derived.by(() => {
    const namespace: Namespace | undefined =
      page.data?.namespace ??
      $namespaces.find(
        (namespace) => namespace.namespaceInfo?.name === activeNamespaceName,
      );
    const capabilityState = namespaceCapabilityState(
      namespace?.namespaceInfo?.capabilities ?? undefined,
      'standaloneNexusOperation',
    );
    return capabilityState === 'unsupported';
  });

  const getRoutes = (namespace: string) => {
    return {
      workflowsRoute: routeForWorkflows({ namespace }),
      agentsRoute: routeForAgents({ namespace }),
      standaloneActivitiesRoute: routeForStandaloneActivities({ namespace }),
      standaloneNexusOperationsRoute: routeForStandaloneNexusOperations({
        namespace,
      }),
      schedulesRoute: routeForSchedules({ namespace }),
      batchOperationsRoute: routeForBatchOperations({ namespace }),
      workersRoute: routeForWorkers({ namespace }),
      workerDeploymentsRoute: routeForWorkerDeployments({ namespace }),
      archivalRoute: routeForArchivalWorkflows({ namespace }),
      catalogRoute: routeForCatalog({ namespace }),
      namespacesRoute: routeForNamespaces(),
      nexusRoute: routeForNexus(),
      historyImportRoute: routeForEventHistoryImport(),
    };
  };

  const getNavPrimaryLinks = (
    {
      workflowsRoute,
      agentsRoute,
      standaloneActivitiesRoute,
      standaloneNexusOperationsRoute,
      schedulesRoute,
      batchOperationsRoute,
      workersRoute,
      workerDeploymentsRoute,
      archivalRoute,
      namespacesRoute,
      nexusRoute,
    }: {
      workflowsRoute: string;
      agentsRoute: string;
      standaloneActivitiesRoute: string;
      standaloneNexusOperationsRoute: string;
      schedulesRoute: string;
      batchOperationsRoute: string;
      workersRoute: string;
      workerDeploymentsRoute: string;
      archivalRoute: string;
      namespacesRoute: string;
      nexusRoute: string;
      historyImportRoute: string;
    },
    inProgressBatch: boolean,
  ): NavLinkItem[] => {
    return [
      {
        href: namespacesRoute,
        Icon: IconTemporalNamespaces,
        testId: 'namespace-button',
        label: translate('common.namespaces'),
        isActive: (path) =>
          path.includes(namespacesRoute) &&
          !path.includes(workflowsRoute) &&
          !path.includes(agentsRoute) &&
          !path.includes(schedulesRoute) &&
          !path.includes(batchOperationsRoute) &&
          !path.includes(workersRoute) &&
          !path.includes(workerDeploymentsRoute) &&
          !path.includes(standaloneActivitiesRoute) &&
          !path.includes(standaloneNexusOperationsRoute) &&
          !path.includes(archivalRoute),
      },
      {
        href: workflowsRoute,
        Icon: IconTemporalWorkflow,
        testId: 'workflow-button',
        label: translate('common.workflows'),
        isActive: (path) => path.includes(workflowsRoute),
      },
      {
        href: standaloneActivitiesRoute,
        Icon: IconTemporalActivity,
        testId: 'activity-button',
        label: translate('standalone-activities.standalone-activities'),
        isActive: (path) => path.includes(standaloneActivitiesRoute),
        hidden: !serverMeetsMinimumVersion('1.30.0', $temporalVersion),
      },
      {
        href: standaloneNexusOperationsRoute,
        Icon: IconTemporalNexus,
        testId: 'nexus-button',
        label: translate(
          'standalone-nexus-operations.standalone-nexus-operations',
        ),
        isActive: (path) => path.includes(standaloneNexusOperationsRoute),
        hidden: nexusOperationsLinkHidden,
      },
      {
        href: schedulesRoute,
        Icon: IconTemporalSchedules,
        testId: 'schedules-button',
        label: translate('common.schedules'),
        isActive: (path) => path.includes(schedulesRoute),
      },
      {
        href: agentsRoute,
        Icon: IconAgent,
        testId: 'agents-button',
        label: translate('common.agents'),
        isActive: (path) => path.includes(agentsRoute),
      },
      {
        href: batchOperationsRoute,
        Icon: IconTemporalBatch,
        testId: 'batch-operation-button',
        label: translate('batch.nav-title'),
        tooltip: translate('batch.list-page-title'),
        animate: inProgressBatch,
        isActive: (path) => path.includes(batchOperationsRoute),
      },
      {
        href: workersRoute,
        Icon: IconTemporalWorker,
        testId: 'workers-button',
        label: translate('workers.workers'),
        tooltip: translate('workers.workers'),
        isActive: (path) =>
          path.includes(workersRoute) || path.includes(workerDeploymentsRoute),
      },
      {
        href: nexusRoute,
        Icon: IconTemporalNexus,
        testId: 'nexus-button',
        label: translate('nexus.nexus'),
        hidden: !page.data?.systemInfo?.capabilities?.nexus,
        isActive: (path) => {
          const match = path.split('/').find((segment) => segment === 'nexus');
          return !!match;
        },
      },
    ];
  };

  const getNavSecondaryLinks = (
    {
      archivalRoute,
      historyImportRoute,
    }: {
      workflowsRoute: string;
      agentsRoute: string;
      standaloneActivitiesRoute: string;
      schedulesRoute: string;
      batchOperationsRoute: string;
      workerDeploymentsRoute: string;
      archivalRoute: string;
      namespacesRoute: string;
      nexusRoute: string;
      historyImportRoute: string;
    },
    _inProgressBatch: boolean,
  ): NavLinkItem[] => {
    return [
      {
        href: archivalRoute,
        Icon: IconArchive,
        testId: 'archives-button',
        label: translate('common.archive'),
        isActive: (path) => path.includes(archivalRoute),
      },
      {
        href: historyImportRoute,
        Icon: IconImport,
        testId: 'import-button',
        label: translate('common.import'),
        isActive: (path) => path.includes(historyImportRoute),
      },
      {
        href: 'http://docs.temporal.io',
        Icon: IconBook,
        testId: 'book-button',
        label: translate('common.docs'),
        external: true,
      },
    ];
  };

  let routes = $derived(getRoutes(activeNamespaceName));
  let linkList = $derived(
    getNavPrimaryLinks(routes, !!$inProgressBatchOperation),
  );
  let linkListForSecondGroup = $derived(
    getNavSecondaryLinks(routes, !!$inProgressBatchOperation),
  );
  let {
    workflowsRoute,
    agentsRoute,
    schedulesRoute,
    batchOperationsRoute,
    workersRoute,
    workerDeploymentsRoute,
    archivalRoute,
    standaloneActivitiesRoute,
    standaloneNexusOperationsRoute,
    catalogRoute,
  } = $derived(routes);
  let showNamespacePicker = $derived(
    [
      workflowsRoute,
      agentsRoute,
      schedulesRoute,
      workersRoute,
      workerDeploymentsRoute,
      batchOperationsRoute,
      archivalRoute,
      standaloneActivitiesRoute,
      standaloneNexusOperationsRoute,
      catalogRoute,
    ].some((route) => page.url.href.includes(route)),
  );

  function getCurrentHref(namespace: string) {
    const namespacePages = [
      {
        subPath: 'agents',
        fullRoute: routeForAgents({ namespace }),
      },
      {
        subPath: 'schedules',
        fullRoute: routeForSchedules({ namespace }),
      },
      {
        subPath: 'batch-operations',
        fullRoute: routeForBatchOperations({ namespace }),
      },
      {
        subPath: 'activities',
        fullRoute: routeForStandaloneActivities({ namespace }),
      },
      {
        subPath: 'nexus-operations',
        fullRoute: routeForStandaloneNexusOperations({ namespace }),
      },
      {
        subPath: 'workers/deployments',
        fullRoute: routeForWorkerDeployments({ namespace }),
      },
      {
        subPath: 'workers',
        fullRoute: routeForWorkers({ namespace }),
      },
      {
        subPath: 'catalog',
        fullRoute: routeForCatalog({ namespace }),
      },
    ];

    const segments = page.url.pathname.split('/').filter(Boolean);
    const namespaceIndex = segments.indexOf(page.params.namespace);
    const sectionSegments = segments.slice(namespaceIndex + 1);

    for (const { subPath, fullRoute } of namespacePages) {
      if (sectionSegments.join('/').startsWith(subPath)) {
        return fullRoute;
      }
    }

    return routeForWorkflows({ namespace });
  }

  const logout = () => {
    void logoutAuthUser();
  };

  $effect(() => {
    if (updated.current) {
      // Hard refresh when version does not match
      window.location.reload();
    }
  });

  afterNavigate(({ from, to, type }) => {
    const main = document.getElementById('content');
    main?.scrollTo(0, 0);
    if (type === 'enter') return;
    if (from?.url.pathname === '/') return;
    if (from?.url.pathname === to?.url.pathname) return;
    main?.focus({ preventScroll: true });
  });

  setCoreContext({
    getUserIdentifier: () => $authUser.email || '',
  });
</script>

<DarkMode />
<SkipNavigation />

<div
  class="flex h-[calc(100dvh-var(--layout-pt))] w-screen flex-row pt-[var(--environment-banner-height,0px)]"
>
  <EnvironmentBanner text={banner?.text ?? ''} color={banner?.color} />
  <Toaster
    closeButtonLabel={translate('common.close')}
    pop={toaster.pop}
    toasts={toaster.toasts}
    position={toaster.position}
  />
  <div class="sticky top-0 z-30 hidden h-full w-auto md:block">
    <SideNavigation sections={[linkList, linkListForSecondGroup]} {isCloud}>
      {#snippet bottom()}
        {#if !isCloud}
          <NavigationItem
            link={page.data?.settings?.feedbackURL ||
              'https://github.com/temporalio/ui/issues/new/choose'}
            label={translate('common.feedback')}
            Icon={IconFeedback}
            tooltip={translate('common.feedback')}
            external
          />
          {#if page.data?.settings?.notifyOnNewVersion}
            <UpgradeNotice />
          {/if}
        {/if}
      {/snippet}
    </SideNavigation>
  </div>
  <MainContentContainer>
    <DataEncoderSettings />
    <TopNavigation>
      {#snippet left()}
        {#if showNamespacePicker}
          <NamespacePicker {namespaceList} loading={$namespacesLoading} />
        {/if}
      {/snippet}
      {#if showNewsFeed}
        <NewsFeedWidget
          clusterId={newsFeedClusterId}
          source="web-ui"
          previewTheme={$useDarkMode ? 'dark' : 'light'}
        />
      {/if}
      {#if isCloud}
        <a
          href={page.data?.settings?.supportURL ||
            'https://support.temporal.io'}
          target="_blank"
          rel="noopener noreferrer"
          class="flex items-center hover:text-white"
          aria-label="Support"
        >
          <IconSupport />
        </a>
      {/if}
      <UserMenu {logout} />
    </TopNavigation>
    <ExtensionSlot name="app.top-nav.sub-nav" />
    {#snippet main()}
      <div
        class="flex h-full w-full flex-col gap-4 p-4 md:px-8 md:pb-0 md:pt-8"
      >
        <ErrorBoundary>
          {@render children()}
        </ErrorBoundary>
        <!--
          md+ needs a definite height so tables can size against it, and an
          overflowing box drops its padding-bottom from the scroll area. A
          real box survives it: gap-4 (16px) + h-4 (16px) = pb-8's 32px.
        -->
        <div aria-hidden="true" class="hidden shrink-0 md:block md:h-4"></div>
      </div>
    {/snippet}
    {#snippet footer()}
      <BottomNavigation {namespaceList} {isCloud} {showNamespacePicker}>
        {#snippet linksSnippet()}
          {#each [...linkListForSecondGroup]
            .filter((item) => !item.hidden)
            .reverse() as link, i (i)}
            <NavigationItem
              {...link}
              link={link.href}
              data-testid={link.testId}
            />
          {/each}

          <hr class="border-primary" />

          {#each [...linkList]
            .filter((item) => !item.hidden)
            .reverse() as link, i (i)}
            <NavigationItem
              {...link}
              link={link.href}
              data-testid={link.testId}
            />
          {/each}
        {/snippet}
        {#if showNewsFeed}
          <NewsFeedWidget
            clusterId={newsFeedClusterId}
            source="web-ui"
            variant="navigation"
            previewTheme="dark"
          />
        {/if}
        <UserMenuMobile {logout} />
      </BottomNavigation>
    {/snippet}
  </MainContentContainer>
</div>
