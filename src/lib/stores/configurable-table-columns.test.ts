import { get } from 'svelte/store';

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import type { DescribeNamespaceResponse } from '$lib/types';
import type { Settings } from '$lib/types/global';
import { MIN_COLUMN_WIDTH } from '$lib/utilities/column-width';

import {
  addColumn,
  availableNamespaceColumns,
  availableWorkflowSystemSearchAttributeColumns,
  configurableTableColumns,
  DEFAULT_ACTIVITIES_COLUMNS,
  DEFAULT_DEPLOYMENTS_COLUMNS,
  DEFAULT_NAMESPACES_COLUMNS,
  DEFAULT_WORKFLOWS_COLUMNS,
  defaultWorkflowColumns,
  initializeWorkflowColumnDefaults,
  migrateColumnLabels,
  moveColumn,
  NAMESPACES_TABLE_KEY,
  namespacesTableColumns,
  persistedActivitiesTableColumns,
  persistedDeploymentsTableColumns,
  persistedNamespacesTableColumns,
  persistedWorkflowTableColumns,
  removeColumn,
  resetColumns,
  resizeColumn,
  TABLE_TYPE,
} from './configurable-table-columns';
import { namespaces } from './namespaces';
import { allSearchAttributes } from './search-attributes';

describe('Workflow Table Columns store', () => {
  describe('addColumn', () => {
    test('moves a column from the availableColumns array to the columns array', () => {
      persistedWorkflowTableColumns.set({ default: [{ label: 'Status' }] });
      addColumn('Workflow ID', 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowTableColumns)).toEqual({
        default: [{ label: 'Status' }, { label: 'Workflow ID' }],
      });
    });

    test('adds to the default columns when the saved list is empty', () => {
      persistedWorkflowTableColumns.set({ default: [] });
      addColumn('Task Queue', 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowTableColumns)).toEqual({
        default: [...DEFAULT_WORKFLOWS_COLUMNS, { label: 'Task Queue' }],
      });
    });
  });

  describe('removeColumn', () => {
    test('moves a column from the columns array to the availableColumns array and unpins it', () => {
      persistedWorkflowTableColumns.set({
        default: [{ label: 'Workflow ID' }],
      });
      removeColumn('Workflow ID', 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowTableColumns)).toEqual({ default: [] });
    });
  });

  describe('moveColumn', () => {
    test('moves a column up', () => {
      persistedWorkflowTableColumns.set({
        default: [{ label: 'End' }, { label: 'Start' }],
      });
      moveColumn(1, 0, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowTableColumns)).toEqual({
        default: [{ label: 'Start' }, { label: 'End' }],
      });
    });

    test('moves a column down', () => {
      persistedWorkflowTableColumns.set({
        default: [{ label: 'End' }, { label: 'Start' }],
      });
      moveColumn(0, 1, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowTableColumns)).toEqual({
        default: [{ label: 'Start' }, { label: 'End' }],
      });
    });
  });

  describe('resizeColumn', () => {
    test('sets the width of the targeted column only', () => {
      persistedWorkflowTableColumns.set({
        default: [{ label: 'Start' }, { label: 'End' }],
      });
      resizeColumn('Start', 240, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowTableColumns)).toEqual({
        default: [{ label: 'Start', width: 240 }, { label: 'End' }],
      });
    });

    test('clamps the width to the minimum column width', () => {
      persistedWorkflowTableColumns.set({
        default: [{ label: 'Start' }],
      });
      resizeColumn('Start', 10, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowTableColumns)).toEqual({
        default: [{ label: 'Start', width: MIN_COLUMN_WIDTH }],
      });
    });

    test('removes the width when resizing to undefined', () => {
      persistedWorkflowTableColumns.set({
        default: [{ label: 'Start', width: 240 }],
      });
      resizeColumn('Start', undefined, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowTableColumns)).toEqual({
        default: [{ label: 'Start' }],
      });
    });

    test('preserves other column properties', () => {
      persistedWorkflowTableColumns.set({
        default: [{ label: 'Start', pinned: true, width: 100 }],
      });
      resizeColumn('Start', 240, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowTableColumns)).toEqual({
        default: [{ label: 'Start', pinned: true, width: 240 }],
      });
    });

    test('leaves other namespaces untouched', () => {
      persistedWorkflowTableColumns.set({
        default: [{ label: 'Start' }],
        other: [{ label: 'Start' }],
      });
      resizeColumn('Start', 240, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowTableColumns)).toEqual({
        default: [{ label: 'Start', width: 240 }],
        other: [{ label: 'Start' }],
      });
    });
  });
});

describe('Deployment Table Columns store', () => {
  test('Latest Version is hidden by default', () => {
    expect(
      DEFAULT_DEPLOYMENTS_COLUMNS.some(
        ({ label }) => label === 'Latest Version',
      ),
    ).toBe(false);
  });

  describe('addColumn', () => {
    test('adds the Latest Version column and persists it', () => {
      persistedDeploymentsTableColumns.set({
        default: [{ label: 'Deployment' }],
      });
      addColumn('Latest Version', 'default', TABLE_TYPE.DEPLOYMENTS);
      expect(get(persistedDeploymentsTableColumns)).toEqual({
        default: [{ label: 'Deployment' }, { label: 'Latest Version' }],
      });
    });
  });

  describe('removeColumn', () => {
    test('removes the Latest Version column', () => {
      persistedDeploymentsTableColumns.set({
        default: [{ label: 'Latest Version' }],
      });
      removeColumn('Latest Version', 'default', TABLE_TYPE.DEPLOYMENTS);
      expect(get(persistedDeploymentsTableColumns)).toEqual({ default: [] });
    });
  });

  describe('resizeColumn', () => {
    test('writes the width to the deployments store, not the workflows store', () => {
      persistedWorkflowTableColumns.set({
        default: [{ label: 'Deployment' }],
      });
      persistedDeploymentsTableColumns.set({
        default: [{ label: 'Deployment' }],
      });
      resizeColumn('Deployment', 320, 'default', TABLE_TYPE.DEPLOYMENTS);
      expect(get(persistedDeploymentsTableColumns)).toEqual({
        default: [{ label: 'Deployment', width: 320 }],
      });
      expect(get(persistedWorkflowTableColumns)).toEqual({
        default: [{ label: 'Deployment' }],
      });
    });
  });
});

describe('migrateColumnLabels', () => {
  const migrate = migrateColumnLabels({
    'Start Time': 'Start',
    'Close Time': 'End',
    'Activity Type': 'Type',
  });

  test('renames columns matching the provided label map', () => {
    const state = {
      default: [
        { label: 'Status' },
        { label: 'Activity Type' },
        { label: 'Start Time' },
        { label: 'Close Time' },
      ],
    };

    expect(migrate(state)).toEqual({
      default: [
        { label: 'Status' },
        { label: 'Type' },
        { label: 'Start' },
        { label: 'End' },
      ],
    });
  });

  test('preserves other column properties like pinned', () => {
    const state = {
      default: [{ label: 'Activity Type', pinned: true }],
    };

    expect(migrate(state)).toEqual({
      default: [{ label: 'Type', pinned: true }],
    });
  });

  test('migrates labels across multiple namespaces', () => {
    const state = {
      default: [{ label: 'Start Time' }],
      other: [{ label: 'Close Time' }],
    };

    expect(migrate(state)).toEqual({
      default: [{ label: 'Start' }],
      other: [{ label: 'End' }],
    });
  });

  test('dedupes when a renamed label collides with an existing one', () => {
    const state = {
      default: [{ label: 'Start' }, { label: 'Start Time' }],
    };

    expect(migrate(state)).toEqual({
      default: [{ label: 'Start' }],
    });
  });

  test('returns the same reference when nothing needs migrating', () => {
    const state = {
      default: [{ label: 'Status' }, { label: 'Type' }, { label: 'Start' }],
    };

    expect(migrate(state)).toBe(state);
  });

  test('handles undefined namespace columns', () => {
    const state = { default: undefined };

    expect(migrate(state)).toEqual({ default: undefined });
  });
});

describe('Namespaces Table Columns store', () => {
  test('uses the default columns when nothing is saved', () => {
    persistedNamespacesTableColumns.set({});
    expect(get(namespacesTableColumns)).toEqual(DEFAULT_NAMESPACES_COLUMNS);
  });

  test('saves changes under the namespaces table key only', () => {
    persistedNamespacesTableColumns.set({});
    addColumn('ID', NAMESPACES_TABLE_KEY, TABLE_TYPE.NAMESPACES);
    expect(get(persistedNamespacesTableColumns)).toEqual({
      [NAMESPACES_TABLE_KEY]: [...DEFAULT_NAMESPACES_COLUMNS, { label: 'ID' }],
    });
    expect(get(namespacesTableColumns)).toContainEqual({ label: 'ID' });
  });

  test('works on the default columns after every column is removed', () => {
    persistedNamespacesTableColumns.set({ [NAMESPACES_TABLE_KEY]: [] });
    expect(get(namespacesTableColumns)).toEqual(DEFAULT_NAMESPACES_COLUMNS);

    moveColumn(0, 1, NAMESPACES_TABLE_KEY, TABLE_TYPE.NAMESPACES);
    expect(get(namespacesTableColumns)).toEqual([
      DEFAULT_NAMESPACES_COLUMNS[1],
      DEFAULT_NAMESPACES_COLUMNS[0],
      ...DEFAULT_NAMESPACES_COLUMNS.slice(2),
    ]);

    persistedNamespacesTableColumns.set({ [NAMESPACES_TABLE_KEY]: [] });
    removeColumn('Name', NAMESPACES_TABLE_KEY, TABLE_TYPE.NAMESPACES);
    expect(get(namespacesTableColumns)).not.toContainEqual({ label: 'Name' });
    expect(get(namespacesTableColumns)).toHaveLength(
      DEFAULT_NAMESPACES_COLUMNS.length - 1,
    );
  });

  test('lists only the columns that are not in use as available', () => {
    persistedNamespacesTableColumns.set({
      [NAMESPACES_TABLE_KEY]: [{ label: 'Name' }, { label: 'ID' }],
    });
    const available = get(availableNamespaceColumns).map(({ label }) => label);
    expect(available).not.toContain('Name');
    expect(available).not.toContain('ID');
    expect(available).toContain('Owner');
  });
});

describe('Workflow default columns from server settings', () => {
  const workflowColumns = (namespace = 'default') =>
    get(configurableTableColumns)[namespace]?.workflows;

  beforeEach(() => {
    persistedWorkflowTableColumns.set({});
    persistedActivitiesTableColumns.set({});
    namespaces.set([]);
    allSearchAttributes.set({ customAttributes: {}, systemAttributes: {} });
  });

  afterEach(() => {
    initializeWorkflowColumnDefaults([]);
  });

  test('uses the server default columns in order without saving them', () => {
    initializeWorkflowColumnDefaults(['Type', 'Status', 'Task Queue']);

    expect(workflowColumns()).toEqual([
      { label: 'Type' },
      { label: 'Status' },
      { label: 'Task Queue' },
    ]);
    expect(get(persistedWorkflowTableColumns)).toEqual({});
  });

  test('prefers the saved columns over the server default', () => {
    persistedWorkflowTableColumns.set({ default: [{ label: 'Run ID' }] });
    initializeWorkflowColumnDefaults(['Type', 'Status']);

    expect(workflowColumns()).toEqual([{ label: 'Run ID' }]);
  });

  test('uses the server default when the saved list is empty', () => {
    persistedWorkflowTableColumns.set({ default: [] });
    initializeWorkflowColumnDefaults(['Type', 'Status']);

    expect(workflowColumns()).toEqual([{ label: 'Type' }, { label: 'Status' }]);
  });

  test('uses the built-in default when there is no server default', () => {
    initializeWorkflowColumnDefaults([]);

    expect(workflowColumns()).toEqual(DEFAULT_WORKFLOWS_COLUMNS);
  });

  test('drops labels that are not system columns or custom search attributes of the namespace', () => {
    allSearchAttributes.set({
      customAttributes: { CustomerId: 'Keyword' },
      systemAttributes: {},
    });
    initializeWorkflowColumnDefaults([
      'Status',
      'CustomerId',
      'Typo',
      'status',
      'constructor',
      'Parent Namespace',
    ]);

    expect(get(defaultWorkflowColumns)).toEqual([
      { label: 'Status' },
      { label: 'CustomerId' },
      { label: 'Parent Namespace' },
    ]);
  });

  test('uses the built-in default when no server label is valid', () => {
    initializeWorkflowColumnDefaults(['Typo', 'constructor', 'CustomerId']);

    expect(get(defaultWorkflowColumns)).toEqual(DEFAULT_WORKFLOWS_COLUMNS);
  });

  test('adds and moves columns starting from the server default', () => {
    initializeWorkflowColumnDefaults(['Type', 'Status']);

    addColumn('Task Queue', 'default', TABLE_TYPE.WORKFLOWS);
    expect(get(persistedWorkflowTableColumns)).toEqual({
      default: [
        { label: 'Type' },
        { label: 'Status' },
        { label: 'Task Queue' },
      ],
    });

    persistedWorkflowTableColumns.set({});
    moveColumn(0, 1, 'default', TABLE_TYPE.WORKFLOWS);
    expect(get(persistedWorkflowTableColumns)).toEqual({
      default: [{ label: 'Status' }, { label: 'Type' }],
    });
  });

  test('keeps columns left out of the server default available to add', () => {
    initializeWorkflowColumnDefaults(['Status', 'Type']);

    const available = get(
      availableWorkflowSystemSearchAttributeColumns('default', {
        runtimeEnvironment: { isCloud: false },
      } as Settings),
    ).map(({ label }) => label);

    expect(available).toContain('Run ID');
    expect(available).not.toContain('Status');
  });

  test('does not save the defaults of other namespaces when one namespace changes', () => {
    namespaces.set([
      { namespaceInfo: { name: 'default' } },
      { namespaceInfo: { name: 'other' } },
    ] as DescribeNamespaceResponse[]);
    const unsubscribe = configurableTableColumns.subscribe(() => {});

    addColumn('Task Queue', 'default', TABLE_TYPE.WORKFLOWS);

    expect(get(persistedWorkflowTableColumns)).toEqual({
      default: [...DEFAULT_WORKFLOWS_COLUMNS, { label: 'Task Queue' }],
    });
    expect(get(persistedActivitiesTableColumns)).toEqual({});
    expect(workflowColumns('other')).toEqual(DEFAULT_WORKFLOWS_COLUMNS);
    expect(get(configurableTableColumns).other?.activities).toEqual(
      DEFAULT_ACTIVITIES_COLUMNS,
    );

    initializeWorkflowColumnDefaults(['Type']);
    expect(workflowColumns('other')).toEqual([{ label: 'Type' }]);

    unsubscribe();
  });

  test('resetColumns clears only the saved columns of the given namespace', () => {
    persistedWorkflowTableColumns.set({
      default: [{ label: 'Run ID' }],
      other: [{ label: 'Type' }],
    });
    initializeWorkflowColumnDefaults(['Status', 'Task Queue']);

    resetColumns('default', TABLE_TYPE.WORKFLOWS);

    expect(get(persistedWorkflowTableColumns)).toEqual({
      other: [{ label: 'Type' }],
    });
    expect(
      JSON.parse(localStorage.getItem('namespace-workflow-table-columns')!),
    ).toEqual({ other: [{ label: 'Type' }] });
    expect(workflowColumns()).toEqual([
      { label: 'Status' },
      { label: 'Task Queue' },
    ]);
  });
});
