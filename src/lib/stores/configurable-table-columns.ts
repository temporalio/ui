import { derived, type Readable } from 'svelte/store';

import type { Settings } from '$lib/types/global';
import { MIN_COLUMN_WIDTH } from '$lib/utilities/column-width';

import { customSearchAttributes } from './search-attributes';
import {
  createUserPreference,
  type UserPreference,
  type UserPreferenceKey,
} from './user-preference';

export const WorkflowHeaderLabels = [
  'Status',
  'Workflow ID',
  'Run ID',
  'Type',
  'Start',
  'End',
  'History Size',
  'History Length',
  'Execution Time',
  'Execution Duration',
  'State Transitions',
  'Parent Namespace',
  'Task Queue',
  'Scheduled By ID',
  'Scheduled Start Time',
] as const;

export type WorkflowHeaderLabel = (typeof WorkflowHeaderLabels)[number];

// https://github.com/microsoft/TypeScript/issues/29729
// https://stackoverflow.com/a/61048124
type AnyWorkflowHeaderLabel = WorkflowHeaderLabel | (string & {});

export type ConfigurableTableHeader = {
  label: AnyWorkflowHeaderLabel;
  pinned?: boolean;
  width?: number;
};

export const TABLE_TYPE = {
  WORKFLOWS: 'workflows',
  SCHEDULES: 'schedules',
  ACTIVITIES: 'activities',
  DEPLOYMENTS: 'deployments',
  NEXUS_OPERATIONS: 'nexus-operations',
  NAMESPACES: 'namespaces',
} as const;

export const NAMESPACES_TABLE_KEY = 'all-namespaces';

type Keys = keyof typeof TABLE_TYPE;
export type ConfigurableTableType = (typeof TABLE_TYPE)[Keys];
export type NamespaceScopedTableType = Exclude<
  ConfigurableTableType,
  typeof TABLE_TYPE.NAMESPACES
>;

type State = {
  [namespace: string]: ConfigurableTableHeader[] | undefined;
};

type Action =
  | {
      type: 'CONFIGURABLE_COLUMN.ADD';
      payload: {
        label: AnyWorkflowHeaderLabel;
        namespace: string;
        table: ConfigurableTableType;
      };
    }
  | {
      type: 'CONFIGURABLE_COLUMN.REMOVE';
      payload: {
        label: AnyWorkflowHeaderLabel;
        namespace: string;
        table: ConfigurableTableType;
      };
    }
  | {
      type: 'CONFIGURABLE_COLUMN.MOVE';
      payload: {
        from: number;
        to: number;
        namespace: string;
        table: ConfigurableTableType;
      };
    }
  | {
      type: 'CONFIGURABLE_COLUMN.RESIZE';
      payload: {
        label: AnyWorkflowHeaderLabel;
        width: number | undefined;
        namespace: string;
        table: ConfigurableTableType;
      };
    };

export const DEFAULT_WORKFLOWS_COLUMNS: ConfigurableTableHeader[] = [
  { label: 'Status' },
  { label: 'Workflow ID' },
  { label: 'Run ID' },
  { label: 'Type' },
  { label: 'Start' },
  { label: 'End' },
];

const DEFAULT_AVAILABLE_WORKFLOWS_COLUMNS: ConfigurableTableHeader[] = [
  { label: 'History Size' },
  { label: 'History Length' },
  { label: 'Execution Time' },
  { label: 'Execution Duration' },
  { label: 'State Transitions' },
  { label: 'Task Queue' },
  { label: 'Scheduled By ID' },
  { label: 'Scheduled Start Time' },
  { label: 'Deployment' },
  { label: 'Deployment Version' },
  { label: 'Versioning Behavior' },
  { label: 'Change Version' },
];

const DEFAULT_AVAILABLE_WORKFLOWS_COLUMNS_CORE: ConfigurableTableHeader[] = [
  ...DEFAULT_AVAILABLE_WORKFLOWS_COLUMNS,
  { label: 'Parent Namespace' },
];

const DEFAULT_SCHEDULES_COLUMNS: ConfigurableTableHeader[] = [
  { label: 'Status' },
  { label: 'Schedule ID' },
  { label: 'Workflow Type' },
  { label: 'Recent Runs' },
  { label: 'Upcoming Runs' },
  { label: 'Schedule Spec' },
];

export const ActivityHeaderLabels = [
  'Activity ID',
  'Run ID',
  'Type',
  'Task Queue',
  'Start',
  'End',
  'Status',
  'Execution Duration',
  'State Transitions',
  'Execution Time',
] as const;

export type ActivityHeaderLabel = (typeof ActivityHeaderLabels)[number];

export const NexusOperationHeaderLabels = [
  'Operation ID',
  'Run ID',
  'Endpoint',
  'Service',
  'Operation',
  'Status',
  'Schedule Time',
  'Close Time',
  'Execution Duration',
  'State Transitions',
] as const;

export type NexusOperationHeaderLabel =
  (typeof NexusOperationHeaderLabels)[number];

export const DEFAULT_ACTIVITIES_COLUMNS: ConfigurableTableHeader[] = [
  { label: 'Status' },
  { label: 'Activity ID' },
  { label: 'Run ID' },
  { label: 'Type' },
  { label: 'Start' },
  { label: 'End' },
];

const DEFAULT_AVAILABLE_ACTIVITIES_COLUMNS: ConfigurableTableHeader[] = [
  { label: 'Task Queue' },
  { label: 'Execution Duration' },
  { label: 'State Transitions' },
  { label: 'Execution Time' },
];

export const DeploymentHeaderLabels = [
  'Deployment',
  'Current Version',
  'Latest Version',
  'Created At',
] as const;

export type DeploymentHeaderLabel = (typeof DeploymentHeaderLabels)[number];

export const DEFAULT_DEPLOYMENTS_COLUMNS: ConfigurableTableHeader[] = [
  { label: 'Deployment' },
  { label: 'Current Version' },
  { label: 'Created At' },
];

const DEFAULT_AVAILABLE_DEPLOYMENTS_COLUMNS: ConfigurableTableHeader[] = [
  { label: 'Latest Version' },
];

export const DEFAULT_NEXUS_OPERATIONS_COLUMNS: ConfigurableTableHeader[] = [
  { label: 'Status' },
  { label: 'Operation ID' },
  { label: 'Run ID' },
  { label: 'Endpoint' },
  { label: 'Service' },
  { label: 'Operation' },
  { label: 'Schedule Time' },
  { label: 'Close Time' },
];

const DEFAULT_AVAILABLE_NEXUS_OPERATIONS_COLUMNS: ConfigurableTableHeader[] = [
  { label: 'Close Time' },
  { label: 'Execution Duration' },
  { label: 'State Transitions' },
];

export const NamespaceHeaderLabels = [
  'Name',
  'Description',
  'Owner',
  'Retention Period',
  'Global',
  'Clusters',
  'Active Cluster',
  'History Archival',
  'Visibility Archival',
  'Failover Version',
  'ID',
] as const;

export type NamespaceHeaderLabel = (typeof NamespaceHeaderLabels)[number];

export const DEFAULT_NAMESPACES_COLUMNS: ConfigurableTableHeader[] = [
  { label: 'Name' },
  { label: 'Description' },
  { label: 'Owner' },
  { label: 'Retention Period' },
];

const DEFAULT_AVAILABLE_NAMESPACES_COLUMNS: ConfigurableTableHeader[] = [
  { label: 'Clusters' },
  { label: 'Global' },
  { label: 'Active Cluster' },
  { label: 'History Archival' },
  { label: 'Visibility Archival' },
  { label: 'Failover Version' },
  { label: 'ID' },
];

const createTableColumnsPreference = (
  key: UserPreferenceKey,
  legacyKey: string,
) => createUserPreference<State>(key, {}, { legacyKey });

export const persistedWorkflowsTableColumns = createTableColumnsPreference(
  'workflowsTableColumns',
  'namespace-workflow-table-columns',
);

export const persistedSchedulesTableColumns = createTableColumnsPreference(
  'schedulesTableColumns',
  'namespace-schedules-table-columns',
);

export const persistedActivitiesTableColumns = createTableColumnsPreference(
  'activitiesTableColumns',
  'namespace-activities-table-columns',
);

export const migrateColumnLabels =
  (renamedLabels: Record<string, AnyWorkflowHeaderLabel>) =>
  (state: State): State => {
    let didChange = false;

    const migrated = Object.fromEntries(
      Object.entries(state).map(([namespace, columns]) => {
        if (!columns) return [namespace, columns];

        const seen = new Set<AnyWorkflowHeaderLabel>();
        const nextColumns = columns.reduce<ConfigurableTableHeader[]>(
          (acc, column) => {
            const label = renamedLabels[column.label];
            if (label) didChange = true;
            const nextLabel = label ?? column.label;

            if (seen.has(nextLabel)) {
              didChange = true;
              return acc;
            }

            seen.add(nextLabel);
            acc.push(label ? { ...column, label: nextLabel } : column);
            return acc;
          },
          [],
        );

        return [namespace, nextColumns];
      }),
    );

    return didChange ? migrated : state;
  };

export const persistedDeploymentsTableColumns = createTableColumnsPreference(
  'deploymentsTableColumns',
  'namespace-deployment-table-columns',
);

export const persistedNexusOperationsTableColumns =
  createTableColumnsPreference(
    'nexusOperationsTableColumns',
    'namespace-nexus-operations-table-columns',
  );

export const persistedNamespacesTableColumns = createTableColumnsPreference(
  'namespacesTableColumns',
  'namespaces-table-columns',
);

const columnsOrDefault = (
  columns: State,
  namespace: string,
  defaultColumns: ConfigurableTableHeader[],
) => {
  const saved = columns?.[namespace];
  return saved?.length ? saved : defaultColumns;
};

export const tableColumns = (
  namespace: string,
  table: NamespaceScopedTableType,
): Readable<ConfigurableTableHeader[]> =>
  derived(getPersistedColumns(table), ($columns) =>
    columnsOrDefault($columns, namespace, getDefaultColumns(table)),
  );

const availableColumns = (
  namespace: string,
  table: NamespaceScopedTableType,
  columns: ConfigurableTableHeader[],
): Readable<ConfigurableTableHeader[]> =>
  derived(tableColumns(namespace, table), ($tableColumns) =>
    columns.filter(
      (header) =>
        !$tableColumns.some((column) => column.label === header.label),
    ),
  );

export const availableWorkflowSystemSearchAttributeColumns = (
  namespace: string,
  settings: Settings,
): Readable<ConfigurableTableHeader[]> =>
  availableColumns(namespace, TABLE_TYPE.WORKFLOWS, [
    ...DEFAULT_WORKFLOWS_COLUMNS,
    ...(settings?.runtimeEnvironment?.isCloud
      ? DEFAULT_AVAILABLE_WORKFLOWS_COLUMNS
      : DEFAULT_AVAILABLE_WORKFLOWS_COLUMNS_CORE),
  ]);

export const availableScheduleColumns = (
  namespace: string,
): Readable<ConfigurableTableHeader[]> =>
  availableColumns(namespace, TABLE_TYPE.SCHEDULES, DEFAULT_SCHEDULES_COLUMNS);

export const availableActivityColumns = (
  namespace: string,
): Readable<ConfigurableTableHeader[]> =>
  availableColumns(namespace, TABLE_TYPE.ACTIVITIES, [
    ...DEFAULT_ACTIVITIES_COLUMNS,
    ...DEFAULT_AVAILABLE_ACTIVITIES_COLUMNS,
  ]);

export const availableDeploymentColumns = (
  namespace: string,
): Readable<ConfigurableTableHeader[]> =>
  availableColumns(namespace, TABLE_TYPE.DEPLOYMENTS, [
    ...DEFAULT_DEPLOYMENTS_COLUMNS,
    ...DEFAULT_AVAILABLE_DEPLOYMENTS_COLUMNS,
  ]);

export const availableNexusOperationColumns = (
  namespace: string,
): Readable<ConfigurableTableHeader[]> =>
  availableColumns(namespace, TABLE_TYPE.NEXUS_OPERATIONS, [
    ...DEFAULT_NEXUS_OPERATIONS_COLUMNS,
    ...DEFAULT_AVAILABLE_NEXUS_OPERATIONS_COLUMNS,
  ]);

export const namespacesTableColumns: Readable<ConfigurableTableHeader[]> =
  derived(
    persistedNamespacesTableColumns,
    ($persistedNamespacesTableColumns) => {
      const columns = $persistedNamespacesTableColumns?.[NAMESPACES_TABLE_KEY];
      return columns?.length ? columns : DEFAULT_NAMESPACES_COLUMNS;
    },
  );

export const availableNamespaceColumns: Readable<ConfigurableTableHeader[]> =
  derived(namespacesTableColumns, ($namespacesTableColumns) =>
    [
      ...DEFAULT_NAMESPACES_COLUMNS,
      ...DEFAULT_AVAILABLE_NAMESPACES_COLUMNS,
    ].filter(
      (header) =>
        !$namespacesTableColumns.some(
          (column) => column.label === header.label,
        ),
    ),
  );

export const availableCustomSearchAttributeColumns = (
  namespace: string,
  table: NamespaceScopedTableType = TABLE_TYPE.WORKFLOWS,
): Readable<ConfigurableTableHeader[]> =>
  derived(
    [customSearchAttributes, tableColumns(namespace, table)],
    ([$customSearchAttributes, $tableColumns]) =>
      Object.keys($customSearchAttributes)
        .filter(
          (searchAttribute) =>
            !$tableColumns.some((column) => column.label === searchAttribute),
        )
        .map((key) => ({
          label: key,
        })),
  );

const getDefaultColumns = (table: ConfigurableTableType) => {
  switch (table) {
    case TABLE_TYPE.WORKFLOWS:
      return DEFAULT_WORKFLOWS_COLUMNS;
    case TABLE_TYPE.SCHEDULES:
      return DEFAULT_SCHEDULES_COLUMNS;
    case TABLE_TYPE.ACTIVITIES:
      return DEFAULT_ACTIVITIES_COLUMNS;
    case TABLE_TYPE.DEPLOYMENTS:
      return DEFAULT_DEPLOYMENTS_COLUMNS;
    case TABLE_TYPE.NEXUS_OPERATIONS:
      return DEFAULT_NEXUS_OPERATIONS_COLUMNS;
    case TABLE_TYPE.NAMESPACES:
      return DEFAULT_NAMESPACES_COLUMNS;
  }
};

const reducer = (action: Action, state: State): State => {
  const defaultColumns = getDefaultColumns(action.payload.table);
  const columnsFor = (namespace: string) =>
    columnsOrDefault(state, namespace, defaultColumns);
  switch (action.type) {
    case 'CONFIGURABLE_COLUMN.ADD': {
      const { label, namespace } = action.payload;
      const columns = columnsFor(namespace);

      return {
        ...state,
        [namespace]: [...columns, { label }],
      };
    }
    case 'CONFIGURABLE_COLUMN.REMOVE': {
      const { label: labelToRemove, namespace } = action.payload;
      const columns = columnsFor(namespace);

      return {
        ...state,
        [namespace]: columns.filter(({ label }) => label !== labelToRemove),
      };
    }
    case 'CONFIGURABLE_COLUMN.MOVE': {
      const { from, to, namespace } = action.payload;
      const columns = columnsFor(namespace);
      const tempColumns = [...columns];

      tempColumns.splice(to, 0, tempColumns.splice(from, 1)[0]);

      return {
        ...state,
        [namespace]: tempColumns,
      };
    }
    case 'CONFIGURABLE_COLUMN.RESIZE': {
      const { label: labelToResize, width, namespace } = action.payload;
      const columns = columnsFor(namespace);

      return {
        ...state,
        [namespace]: columns.map((column) => {
          if (column.label !== labelToResize) return column;
          if (width === undefined) {
            const { width: _removed, ...rest } = column;
            return rest;
          }
          return { ...column, width: Math.max(MIN_COLUMN_WIDTH, width) };
        }),
      };
    }
    default:
      return state;
  }
};

const getPersistedColumns = (
  table: ConfigurableTableType,
): UserPreference<State> => {
  switch (table) {
    case TABLE_TYPE.WORKFLOWS:
      return persistedWorkflowsTableColumns;
    case TABLE_TYPE.SCHEDULES:
      return persistedSchedulesTableColumns;
    case TABLE_TYPE.ACTIVITIES:
      return persistedActivitiesTableColumns;
    case TABLE_TYPE.DEPLOYMENTS:
      return persistedDeploymentsTableColumns;
    case TABLE_TYPE.NEXUS_OPERATIONS:
      return persistedNexusOperationsTableColumns;
    case TABLE_TYPE.NAMESPACES:
      return persistedNamespacesTableColumns;
  }
};

const dispatch = (action: Action) => {
  const columns = getPersistedColumns(action.payload.table);
  columns.update((previousState) => reducer(action, previousState));
};

export const addColumn = (
  label: AnyWorkflowHeaderLabel,
  namespace: string,
  table: ConfigurableTableType,
) => {
  dispatch({
    type: 'CONFIGURABLE_COLUMN.ADD',
    payload: { label, namespace, table },
  });
};

export const removeColumn = (
  label: AnyWorkflowHeaderLabel,
  namespace: string,
  table: ConfigurableTableType,
) => {
  dispatch({
    type: 'CONFIGURABLE_COLUMN.REMOVE',
    payload: { label, namespace, table },
  });
};

export const resizeColumn = (
  label: AnyWorkflowHeaderLabel,
  width: number | undefined,
  namespace: string,
  table: ConfigurableTableType,
) => {
  dispatch({
    type: 'CONFIGURABLE_COLUMN.RESIZE',
    payload: { label, width, namespace, table },
  });
};

export const moveColumn = (
  from: number,
  to: number,
  namespace: string,
  table: ConfigurableTableType,
) => {
  dispatch({
    type: 'CONFIGURABLE_COLUMN.MOVE',
    payload: { from, to, namespace, table },
  });
};
