import { get } from 'svelte/store';

import { describe, expect, test } from 'vitest';

import { MIN_COLUMN_WIDTH } from '$lib/utilities/column-width';

import {
  addColumn,
  availableDeploymentColumns,
  availableNamespaceColumns,
  DEFAULT_DEPLOYMENTS_COLUMNS,
  DEFAULT_NAMESPACES_COLUMNS,
  DEFAULT_WORKFLOWS_COLUMNS,
  migrateColumnLabels,
  moveColumn,
  NAMESPACES_TABLE_KEY,
  namespacesTableColumns,
  persistedDeploymentsTableColumns,
  persistedNamespacesTableColumns,
  persistedWorkflowsTableColumns,
  removeColumn,
  resizeColumn,
  TABLE_TYPE,
  tableColumns,
} from './configurable-table-columns';

describe('Workflow Table Columns store', () => {
  describe('addColumn', () => {
    test('moves a column from the availableColumns array to the columns array', () => {
      persistedWorkflowsTableColumns.set({ default: [{ label: 'Status' }] });
      addColumn('Workflow ID', 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowsTableColumns)).toEqual({
        default: [{ label: 'Status' }, { label: 'Workflow ID' }],
      });
    });

    test('adds to the default columns when the saved list is empty', () => {
      persistedWorkflowsTableColumns.set({ default: [] });
      addColumn('Task Queue', 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowsTableColumns)).toEqual({
        default: [...DEFAULT_WORKFLOWS_COLUMNS, { label: 'Task Queue' }],
      });
    });
  });

  describe('removeColumn', () => {
    test('moves a column from the columns array to the availableColumns array and unpins it', () => {
      persistedWorkflowsTableColumns.set({
        default: [{ label: 'Workflow ID' }],
      });
      removeColumn('Workflow ID', 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowsTableColumns)).toEqual({ default: [] });
    });
  });

  describe('moveColumn', () => {
    test('moves a column up', () => {
      persistedWorkflowsTableColumns.set({
        default: [{ label: 'End' }, { label: 'Start' }],
      });
      moveColumn(1, 0, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowsTableColumns)).toEqual({
        default: [{ label: 'Start' }, { label: 'End' }],
      });
    });

    test('moves a column down', () => {
      persistedWorkflowsTableColumns.set({
        default: [{ label: 'End' }, { label: 'Start' }],
      });
      moveColumn(0, 1, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowsTableColumns)).toEqual({
        default: [{ label: 'Start' }, { label: 'End' }],
      });
    });
  });

  describe('resizeColumn', () => {
    test('sets the width of the targeted column only', () => {
      persistedWorkflowsTableColumns.set({
        default: [{ label: 'Start' }, { label: 'End' }],
      });
      resizeColumn('Start', 240, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowsTableColumns)).toEqual({
        default: [{ label: 'Start', width: 240 }, { label: 'End' }],
      });
    });

    test('clamps the width to the minimum column width', () => {
      persistedWorkflowsTableColumns.set({
        default: [{ label: 'Start' }],
      });
      resizeColumn('Start', 10, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowsTableColumns)).toEqual({
        default: [{ label: 'Start', width: MIN_COLUMN_WIDTH }],
      });
    });

    test('removes the width when resizing to undefined', () => {
      persistedWorkflowsTableColumns.set({
        default: [{ label: 'Start', width: 240 }],
      });
      resizeColumn('Start', undefined, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowsTableColumns)).toEqual({
        default: [{ label: 'Start' }],
      });
    });

    test('preserves other column properties', () => {
      persistedWorkflowsTableColumns.set({
        default: [{ label: 'Start', pinned: true, width: 100 }],
      });
      resizeColumn('Start', 240, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowsTableColumns)).toEqual({
        default: [{ label: 'Start', pinned: true, width: 240 }],
      });
    });

    test('leaves other namespaces untouched', () => {
      persistedWorkflowsTableColumns.set({
        default: [{ label: 'Start' }],
        other: [{ label: 'Start' }],
      });
      resizeColumn('Start', 240, 'default', TABLE_TYPE.WORKFLOWS);
      expect(get(persistedWorkflowsTableColumns)).toEqual({
        default: [{ label: 'Start', width: 240 }],
        other: [{ label: 'Start' }],
      });
    });
  });
});

describe('tableColumns', () => {
  test('returns the saved columns for the namespace', () => {
    persistedWorkflowsTableColumns.set({
      default: [{ label: 'Status' }],
      other: [{ label: 'Run ID' }],
    });
    expect(get(tableColumns('default', TABLE_TYPE.WORKFLOWS))).toEqual([
      { label: 'Status' },
    ]);
  });

  test('returns the default columns without saving them when nothing is saved', () => {
    persistedWorkflowsTableColumns.set({});
    expect(get(tableColumns('default', TABLE_TYPE.WORKFLOWS))).toEqual(
      DEFAULT_WORKFLOWS_COLUMNS,
    );
    expect(get(persistedWorkflowsTableColumns)).toEqual({});
  });

  test('returns the default columns when every column was removed', () => {
    persistedDeploymentsTableColumns.set({ default: [] });
    expect(get(tableColumns('default', TABLE_TYPE.DEPLOYMENTS))).toEqual(
      DEFAULT_DEPLOYMENTS_COLUMNS,
    );
  });

  test('reads from the store for the given table', () => {
    persistedWorkflowsTableColumns.set({ default: [{ label: 'Status' }] });
    persistedDeploymentsTableColumns.set({
      default: [{ label: 'Deployment' }],
    });
    expect(get(tableColumns('default', TABLE_TYPE.DEPLOYMENTS))).toEqual([
      { label: 'Deployment' },
    ]);
  });

  test('available columns leave out the columns in use', () => {
    persistedDeploymentsTableColumns.set({
      default: [{ label: 'Deployment' }],
    });
    const available = get(availableDeploymentColumns('default')).map(
      ({ label }) => label,
    );
    expect(available).not.toContain('Deployment');
    expect(available).toContain('Latest Version');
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
      persistedWorkflowsTableColumns.set({
        default: [{ label: 'Deployment' }],
      });
      persistedDeploymentsTableColumns.set({
        default: [{ label: 'Deployment' }],
      });
      resizeColumn('Deployment', 320, 'default', TABLE_TYPE.DEPLOYMENTS);
      expect(get(persistedDeploymentsTableColumns)).toEqual({
        default: [{ label: 'Deployment', width: 320 }],
      });
      expect(get(persistedWorkflowsTableColumns)).toEqual({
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
