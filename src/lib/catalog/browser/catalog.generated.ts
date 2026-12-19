import type { BrowserCatalogArtifact } from './types';

export const catalogArtifact: BrowserCatalogArtifact = {
  sourceHash:
    'a202a8eba51f371e37307172b2192f697c50549522837db312c4a1104138e7bb',
  workspaces: [{ id: 'shared-workflows', controls: ['crash'] }],
  descriptors: [
    {
      id: 'activity-heartbeat',
      title: 'Activity heartbeats',
      description:
        'Reports progress while an activity processes several steps.',
      capabilityTags: ['activities', 'heartbeats'],
      expectedEvidence: [
        'Heartbeat details advance through the configured number of steps.',
      ],
      input: {
        defaultValue: [5, 1000],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Heartbeat steps',
              type: 'integer',
              minimum: 1,
              maximum: 25,
            },
            {
              title: 'Step delay in milliseconds',
              type: 'integer',
              minimum: 1,
              maximum: 1000,
            },
          ],
          items: false,
          maxItems: 2,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'heartbeatWorkflow',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'activity-retry',
      title: 'Activity retry',
      description: 'Fails deterministic activity attempts before succeeding.',
      capabilityTags: ['activities', 'retries'],
      expectedEvidence: [
        'Failed activity attempts followed by success within the retry policy.',
      ],
      input: {
        defaultValue: [2],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Failures before success',
              type: 'integer',
              minimum: 0,
              maximum: 4,
            },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'retryWorkflow',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'activity-timeout',
      title: 'Activity timeout',
      description: 'Demonstrates a start-to-close activity timeout.',
      capabilityTags: ['activities', 'timeouts'],
      expectedEvidence: [
        'A timed-out activity attempt and a workflow result that identifies the timeout.',
      ],
      input: {
        defaultValue: [true],
        schema: {
          type: 'array',
          prefixItems: [
            { title: 'Force the activity to time out', type: 'boolean' },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'timeoutWorkflow',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'child-fan-out',
      title: 'Child workflow fan-out',
      description:
        'Starts 100 child workflows, each of which starts 10 child workflows of its own, for 1,101 workflows in total.',
      capabilityTags: ['child-workflows', 'concurrency'],
      expectedEvidence: [
        'A parent workflow with the configured number of child workflows, each with its own grandchild workflows.',
        'Child workflow IDs extend the parent ID, for example `<parent>-3` and `<parent>-3-7`.',
        'A parent result equal to the total number of workflows in the tree, 1,101 with the defaults.',
      ],
      input: {
        defaultValue: [100, 10],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Child workflows',
              type: 'integer',
              minimum: 1,
              maximum: 200,
            },
            {
              title: 'Grandchild workflows per child',
              type: 'integer',
              minimum: 0,
              maximum: 20,
            },
          ],
          items: false,
          maxItems: 2,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'childFanOut',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'child-workflows',
      title: 'Child workflows',
      description: 'Starts and joins three child workflow executions.',
      capabilityTags: ['child-workflows', 'concurrency'],
      expectedEvidence: [
        'Three child workflow relationships and one joined parent result.',
      ],
      input: {
        defaultValue: [],
        schema: { type: 'array', items: false, maxItems: 0 },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'childWorkflowTest',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'execution-chain',
      title: 'Execution chain',
      description:
        'Builds a Workflow Execution Chain of 14 Runs linked by continue-as-new and workflow retry, for testing the chain page.',
      capabilityTags: [
        'continue-as-new',
        'retries',
        'child-workflows',
        'timers',
      ],
      expectedEvidence: [
        'Fifteen Runs with the same Workflow ID using the defaults: 14 linked by continue-as-new, plus one retry of the Run at index 3.',
        'Each Run has a retried activity, a failed activity, a timer and a child workflow.',
        'Run lengths vary widely: each Run’s timer is the base timer times 1, 12, 3, 30, 1, 6, 20, repeating, so with the defaults the Run at index 3 waits 30 seconds and the Run at index 4 waits 1.',
        'The Run at index 6 schedules about 300 extra activities.',
        'The Run at index 9 schedules about 8,000 extra activities in batches of 1,000, for a history of about 24,000 events.',
        'Sending the `proceed` signal ends the current Run’s signal wait early and adds a signal to it.',
      ],
      setupMarkdown:
        'Run indexes count from 0 and are kept across retries, so a retried Run does not count twice toward the total. A Run listed in `runIndexesThatFailOnce` fails on its first attempt only; the default Retry Policy (`maximumAttempts: 2`) starts its retry.\n\nThese paths are manual only:\n\n- **Off-path Run**: reset a Run from its run page.\n- **Older chain**: start this example again with the same Workflow ID after the chain closes.\n- **Past retention**: walking back past the namespace retention period can’t be reproduced locally.',
      input: {
        defaultValue: {
          totalRuns: 14,
          baseTimerSeconds: 1,
          runIndexesThatFailOnce: [3],
          runIndexesWith300Activities: [6],
          runIndexesWith8000Activities: [9],
        },
        schema: {
          type: 'object',
          properties: {
            totalRuns: {
              description: 'Number of Runs in the chain, not counting retries.',
              type: 'integer',
              minimum: 1,
              maximum: 25,
            },
            baseTimerSeconds: {
              description:
                'Each Run sleeps this long times 1, 12, 3, 30, 1, 6, 20, repeating.',
              type: 'integer',
              minimum: 1,
              maximum: 30,
            },
            runIndexesThatFailOnce: {
              description:
                'Indexes of Runs that fail on their first attempt and are retried.',
              type: 'array',
              items: { type: 'integer', minimum: 0, maximum: 24 },
              uniqueItems: true,
            },
            runIndexesWith300Activities: {
              description:
                'Indexes of Runs that schedule about 300 extra activities.',
              type: 'array',
              items: { type: 'integer', minimum: 0, maximum: 24 },
              uniqueItems: true,
            },
            runIndexesWith8000Activities: {
              description:
                'Indexes of Runs that schedule about 8,000 extra activities, for about 24,000 events.',
              type: 'array',
              items: { type: 'integer', minimum: 0, maximum: 24 },
              uniqueItems: true,
            },
          },
          additionalProperties: false,
        },
      },
      startOptions: {
        defaultValue: { retryPolicy: { maximumAttempts: 2 } },
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'executionChain',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'hello',
      title: 'Hello activity',
      description: 'Runs one activity and returns its greeting.',
      capabilityTags: ['activities', 'terminal-outcome'],
      expectedEvidence: [
        'One completed activity and a completed workflow result.',
      ],
      input: {
        defaultValue: ['Temporal'],
        schema: {
          type: 'array',
          prefixItems: [{ title: 'Name', type: 'string', minLength: 1 }],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'hello',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'high-event-count',
      title: 'High event count',
      description:
        'Runs many concurrent activities to produce a dense history.',
      capabilityTags: ['event-history', 'concurrency'],
      expectedEvidence: [
        'A dense group of concurrent activity events in workflow history.',
      ],
      input: {
        defaultValue: [7, 2000],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Concurrent activity count',
              type: 'integer',
              minimum: 1,
              maximum: 100,
            },
            {
              title: 'Activity delay in milliseconds',
              type: 'integer',
              minimum: 1,
              maximum: 25000,
            },
          ],
          items: false,
          maxItems: 2,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'highEventCountWorkflow',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'large-history',
      title: 'Large event history',
      description:
        'Runs batches of instant activities until the workflow history approaches a target event count, for performance testing with 10k, 25k, or 50k events.',
      capabilityTags: ['event-history', 'activities'],
      expectedEvidence: [
        'A completed workflow whose history length is close to, and never above, the target event count.',
        'The result reports how many activities ran and the final event count.',
      ],
      setupMarkdown:
        'Set **Target event count** to 10000, 25000, or 50000.\n\nA default Temporal server terminates a workflow once its history passes about 51,200 events, so the target is capped at 50,000. Larger histories need `limit.historyCount.error` raised in the server dynamic config.',
      input: {
        defaultValue: [10000, 100],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Target event count',
              type: 'integer',
              minimum: 1000,
              maximum: 50000,
            },
            {
              title: 'Activities per batch',
              type: 'integer',
              minimum: 1,
              maximum: 500,
            },
          ],
          items: false,
          maxItems: 2,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'largeHistory',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'large-payloads',
      title: 'Large payloads',
      description:
        'Starts with a large order document as input and returns a large fulfillment report, for checking how the UI displays big workflow inputs and results.',
      capabilityTags: ['terminal-outcome'],
      expectedEvidence: [
        'A completed workflow whose input is an order with many line items.',
        'A result containing one fulfillment record per requested record count.',
      ],
      setupMarkdown:
        'Raise **Result record count** to grow the result. Each record is roughly 400 bytes, so 2,000 records is about 800 KB, under the default 2 MB payload limit.',
      input: {
        defaultValue: [
          {
            orderId: 'order-large-payload-0001',
            customer: {
              id: 'customer-8675309',
              name: 'Ada Lovelace',
              email: 'ada@example.com',
              shippingAddress: {
                line1: '12 Analytical Engine Way',
                city: 'London',
                postalCode: 'NW1 6XE',
                country: 'GB',
              },
            },
            lineItems: [
              {
                sku: 'SKU-00001',
                description:
                  'Catalog item 1 with a deliberately long description so the payload preview truncates',
                quantity: 1,
                unitPriceCents: 999,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00002',
                description:
                  'Catalog item 2 with a deliberately long description so the payload preview truncates',
                quantity: 2,
                unitPriceCents: 1124,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00003',
                description:
                  'Catalog item 3 with a deliberately long description so the payload preview truncates',
                quantity: 3,
                unitPriceCents: 1249,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00004',
                description:
                  'Catalog item 4 with a deliberately long description so the payload preview truncates',
                quantity: 4,
                unitPriceCents: 1374,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00005',
                description:
                  'Catalog item 5 with a deliberately long description so the payload preview truncates',
                quantity: 1,
                unitPriceCents: 1499,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00006',
                description:
                  'Catalog item 6 with a deliberately long description so the payload preview truncates',
                quantity: 2,
                unitPriceCents: 1624,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00007',
                description:
                  'Catalog item 7 with a deliberately long description so the payload preview truncates',
                quantity: 3,
                unitPriceCents: 1749,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00008',
                description:
                  'Catalog item 8 with a deliberately long description so the payload preview truncates',
                quantity: 4,
                unitPriceCents: 1874,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00009',
                description:
                  'Catalog item 9 with a deliberately long description so the payload preview truncates',
                quantity: 1,
                unitPriceCents: 1999,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00010',
                description:
                  'Catalog item 10 with a deliberately long description so the payload preview truncates',
                quantity: 2,
                unitPriceCents: 2124,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00011',
                description:
                  'Catalog item 11 with a deliberately long description so the payload preview truncates',
                quantity: 3,
                unitPriceCents: 2249,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00012',
                description:
                  'Catalog item 12 with a deliberately long description so the payload preview truncates',
                quantity: 4,
                unitPriceCents: 2374,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00013',
                description:
                  'Catalog item 13 with a deliberately long description so the payload preview truncates',
                quantity: 1,
                unitPriceCents: 2499,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00014',
                description:
                  'Catalog item 14 with a deliberately long description so the payload preview truncates',
                quantity: 2,
                unitPriceCents: 2624,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00015',
                description:
                  'Catalog item 15 with a deliberately long description so the payload preview truncates',
                quantity: 3,
                unitPriceCents: 2749,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00016',
                description:
                  'Catalog item 16 with a deliberately long description so the payload preview truncates',
                quantity: 4,
                unitPriceCents: 2874,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00017',
                description:
                  'Catalog item 17 with a deliberately long description so the payload preview truncates',
                quantity: 1,
                unitPriceCents: 2999,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00018',
                description:
                  'Catalog item 18 with a deliberately long description so the payload preview truncates',
                quantity: 2,
                unitPriceCents: 3124,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00019',
                description:
                  'Catalog item 19 with a deliberately long description so the payload preview truncates',
                quantity: 3,
                unitPriceCents: 3249,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00020',
                description:
                  'Catalog item 20 with a deliberately long description so the payload preview truncates',
                quantity: 4,
                unitPriceCents: 3374,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00021',
                description:
                  'Catalog item 21 with a deliberately long description so the payload preview truncates',
                quantity: 1,
                unitPriceCents: 3499,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00022',
                description:
                  'Catalog item 22 with a deliberately long description so the payload preview truncates',
                quantity: 2,
                unitPriceCents: 3624,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00023',
                description:
                  'Catalog item 23 with a deliberately long description so the payload preview truncates',
                quantity: 3,
                unitPriceCents: 3749,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00024',
                description:
                  'Catalog item 24 with a deliberately long description so the payload preview truncates',
                quantity: 4,
                unitPriceCents: 3874,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00025',
                description:
                  'Catalog item 25 with a deliberately long description so the payload preview truncates',
                quantity: 1,
                unitPriceCents: 3999,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00026',
                description:
                  'Catalog item 26 with a deliberately long description so the payload preview truncates',
                quantity: 2,
                unitPriceCents: 4124,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00027',
                description:
                  'Catalog item 27 with a deliberately long description so the payload preview truncates',
                quantity: 3,
                unitPriceCents: 4249,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00028',
                description:
                  'Catalog item 28 with a deliberately long description so the payload preview truncates',
                quantity: 4,
                unitPriceCents: 4374,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00029',
                description:
                  'Catalog item 29 with a deliberately long description so the payload preview truncates',
                quantity: 1,
                unitPriceCents: 4499,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00030',
                description:
                  'Catalog item 30 with a deliberately long description so the payload preview truncates',
                quantity: 2,
                unitPriceCents: 4624,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00031',
                description:
                  'Catalog item 31 with a deliberately long description so the payload preview truncates',
                quantity: 3,
                unitPriceCents: 4749,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00032',
                description:
                  'Catalog item 32 with a deliberately long description so the payload preview truncates',
                quantity: 4,
                unitPriceCents: 4874,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00033',
                description:
                  'Catalog item 33 with a deliberately long description so the payload preview truncates',
                quantity: 1,
                unitPriceCents: 4999,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00034',
                description:
                  'Catalog item 34 with a deliberately long description so the payload preview truncates',
                quantity: 2,
                unitPriceCents: 5124,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00035',
                description:
                  'Catalog item 35 with a deliberately long description so the payload preview truncates',
                quantity: 3,
                unitPriceCents: 5249,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00036',
                description:
                  'Catalog item 36 with a deliberately long description so the payload preview truncates',
                quantity: 4,
                unitPriceCents: 5374,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00037',
                description:
                  'Catalog item 37 with a deliberately long description so the payload preview truncates',
                quantity: 1,
                unitPriceCents: 5499,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
              {
                sku: 'SKU-00038',
                description:
                  'Catalog item 38 with a deliberately long description so the payload preview truncates',
                quantity: 2,
                unitPriceCents: 5624,
                tags: ['fragile', 'gift-wrap', 'batch-1'],
              },
              {
                sku: 'SKU-00039',
                description:
                  'Catalog item 39 with a deliberately long description so the payload preview truncates',
                quantity: 3,
                unitPriceCents: 5749,
                tags: ['fragile', 'gift-wrap', 'batch-2'],
              },
              {
                sku: 'SKU-00040',
                description:
                  'Catalog item 40 with a deliberately long description so the payload preview truncates',
                quantity: 4,
                unitPriceCents: 5874,
                tags: ['fragile', 'gift-wrap', 'batch-0'],
              },
            ],
            notes:
              'Leave at the front desk.\nCall before delivery.\nThis note spans several lines to exercise multiline strings.',
          },
          200,
        ],
        schema: {
          type: 'array',
          prefixItems: [
            { title: 'Order', type: 'object' },
            {
              title: 'Result record count',
              type: 'integer',
              minimum: 1,
              maximum: 2000,
            },
          ],
          items: false,
          maxItems: 2,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'largePayloads',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'local-activity',
      title: 'Local activity',
      description: 'Runs activity code in the workflow worker process.',
      capabilityTags: ['local-activities', 'activities'],
      expectedEvidence: [
        'A local activity marker and completed workflow result.',
      ],
      input: {
        defaultValue: ['catalog-local'],
        schema: {
          type: 'array',
          prefixItems: [{ title: 'Input data', type: 'string', minLength: 1 }],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'localActivityWorkflow',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'long-activity',
      title: 'Long-running activity',
      description: 'Waits inside an activity before returning a result.',
      capabilityTags: ['activities', 'long-running'],
      expectedEvidence: [
        'An activity remains running for the configured delay and then completes.',
      ],
      input: {
        defaultValue: [5000],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Delay in milliseconds',
              type: 'integer',
              minimum: 1,
              maximum: 25000,
            },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'longActivity',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'nexus-greeting',
      title: 'Nexus greeting',
      description:
        'Calls a Nexus operation from a workflow through a declared Nexus endpoint.',
      capabilityTags: ['nexus', 'terminal-outcome'],
      expectedEvidence: [
        'A completed workflow whose result is the greeting returned by the Nexus operation.',
      ],
      input: {
        defaultValue: ['Temporal'],
        schema: {
          type: 'array',
          prefixItems: [{ title: 'Name', type: 'string', minLength: 1 }],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      setupMarkdown:
        'The workflow calls the `greet` operation on the `catalog-greeting` service through the `ui-catalog` Nexus endpoint.\n\n- **Local development:** the catalog worker creates the endpoint automatically when it starts.\n- **Other environments:** create the endpoint yourself before running, adjusting the address for your server:\n\n```\ntemporal operator nexus endpoint create --name ui-catalog --target-namespace <namespace> --target-task-queue ui-catalog\n```',
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'nexusGreeting',
        nexusEndpoints: ['ui-catalog'],
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'parallel-activities',
      title: 'Parallel activities',
      description: 'Runs three activity commands concurrently.',
      capabilityTags: ['activities', 'concurrency'],
      expectedEvidence: [
        'Three overlapping activity executions and one combined result.',
      ],
      input: {
        defaultValue: ['catalog-parallel'],
        schema: {
          type: 'array',
          prefixItems: [{ title: 'Data ID', type: 'string', minLength: 1 }],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'parallelActivities',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'pending-activities',
      title: 'Pending activities',
      description:
        'Keeps several activities pending indefinitely for debugging: some fail and retry forever, others wait on a task queue no Worker polls. Runs until cancelled or terminated.',
      capabilityTags: ['activities', 'retries'],
      expectedEvidence: [
        'Retrying activities stay pending with a growing attempt count, a last failure, and a next retry time.',
        'Unpolled activities stay pending on attempt 1 with no failure because no Worker polls their task queue.',
        'The workflow keeps running until it is cancelled or terminated.',
      ],
      input: {
        defaultValue: [2, 2],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Retrying activities',
              type: 'integer',
              minimum: 0,
              maximum: 10,
            },
            {
              title: 'Unpolled activities',
              type: 'integer',
              minimum: 0,
              maximum: 10,
            },
          ],
          items: false,
          maxItems: 2,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'pendingActivitiesWorkflow',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'pending-nexus',
      title: 'Pending Nexus operations',
      description:
        'Starts several Nexus operations that keep retrying, so they stay pending on the workflow indefinitely. Runs until cancelled or terminated.',
      capabilityTags: ['nexus', 'retries', 'concurrency'],
      expectedEvidence: [
        'A running workflow with one pending Nexus operation per requested operation, each showing retry attempts and a last failure.',
        'The workflow keeps running until it is cancelled or terminated.',
      ],
      setupMarkdown:
        'The workflow calls the `hold` operation on the `catalog-pending` service through the `ui-catalog-pending-nexus` Nexus endpoint.\n\nThe handler always fails with a retryable error, so every operation stays pending until the workflow is cancelled or terminated.\n\n- **Local development:** the catalog worker creates the endpoint automatically when it starts.\n- **Other environments:** create the endpoint yourself before running:\n\n```\ntemporal operator nexus endpoint create --name ui-catalog-pending-nexus --target-namespace <namespace> --target-task-queue ui-catalog\n```',
      input: {
        defaultValue: [3],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Pending operations',
              type: 'integer',
              minimum: 1,
              maximum: 10,
            },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'pendingNexus',
        nexusEndpoints: ['ui-catalog-pending-nexus'],
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'priority-fairness',
      title: 'Priority and fairness',
      description:
        'Starts a prioritized workflow whose activity inherits its priority.',
      capabilityTags: ['priority-fairness', 'activities'],
      expectedEvidence: [
        'Workflow details show priority and fairness fields; the scheduled activity attributes show inherited priority.',
      ],
      input: {
        defaultValue: [],
        schema: { type: 'array', items: false, maxItems: 0 },
      },
      startOptions: {
        defaultValue: {
          priority: {
            priorityKey: 1,
            fairnessKey: 'catalog',
            fairnessWeight: 2,
          },
        },
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
            priority: {
              type: 'object',
              properties: {
                priorityKey: { type: 'integer', minimum: 1 },
                fairnessKey: { type: 'string', minLength: 1 },
                fairnessWeight: {
                  type: 'number',
                  minimum: 0.001,
                  maximum: 1000,
                },
              },
              required: ['priorityKey', 'fairnessKey', 'fairnessWeight'],
              additionalProperties: false,
            },
          },
          required: ['priority'],
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'priorityFairnessWorkflow',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'satellite-launch-event-groups',
      title: 'Event marker groups',
      description:
        'Launches a rocket and deploys satellites, grouping history events by mission phase and satellite.',
      capabilityTags: ['event-groups', 'signals', 'updates', 'activities'],
      expectedEvidence: [
        'Events grouped under Pre-launch checks, Ascent, and Payload deployment, with deployment events also grouped by satellite.',
        'Launch poll events grouped by the goForLaunch signal, and orbit burn events grouped by both the adjustOrbit update and their satellite.',
      ],
      input: {
        defaultValue: [
          {
            missionName: 'Aurora-7',
            satellites: ['SAT-A', 'SAT-B'],
            launchPollTimeoutSeconds: 30,
          },
        ],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Mission',
              type: 'object',
              properties: {
                missionName: { type: 'string', minLength: 1 },
                satellites: {
                  type: 'array',
                  items: { type: 'string', minLength: 1 },
                  minItems: 1,
                  maxItems: 5,
                  uniqueItems: true,
                },
                launchPollTimeoutSeconds: {
                  type: 'integer',
                  minimum: 5,
                  maximum: 300,
                },
              },
              required: [
                'missionName',
                'satellites',
                'launchPollTimeoutSeconds',
              ],
              additionalProperties: false,
            },
          ],
          items: false,
          minItems: 1,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'satelliteLaunchEventGroups',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'sequential-activities',
      title: 'Sequential activities',
      description: 'Runs three activity commands one after another.',
      capabilityTags: ['activities', 'sequencing'],
      expectedEvidence: [
        'Three non-overlapping activity executions in deterministic order.',
      ],
      input: {
        defaultValue: ['catalog-sequential'],
        schema: {
          type: 'array',
          prefixItems: [{ title: 'Data ID', type: 'string', minLength: 1 }],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'sequentialActivities',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'sequential-markdown-activities',
      title: 'Sequential activities with Markdown summaries',
      description:
        'Runs 20 activities by default with Markdown summaries and retries one step three times.',
      capabilityTags: ['activities', 'sequencing', 'retries'],
      expectedEvidence: [
        'The configured number of non-overlapping activity executions in deterministic order.',
        'When included, logging step 10 fails three attempts and succeeds on attempt four.',
        'Each activity summary displays a Logging System link.',
      ],
      input: {
        defaultValue: [20],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Activity count',
              type: 'integer',
              minimum: 1,
              maximum: 2000,
            },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'sequentialMarkdownActivities',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'sequential-multiline-summary-activities',
      title: 'Sequential activities with multi-line Markdown summaries',
      description:
        'Runs 20 activities by default with Markdown summaries that alternate between a paragraph break and a hard break.',
      capabilityTags: ['activities', 'sequencing'],
      expectedEvidence: [
        'The configured number of non-overlapping activity executions in deterministic order.',
        'Each activity summary spans two Markdown blocks, and the timeline label stays on one line.',
      ],
      input: {
        defaultValue: [20],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Activity count',
              type: 'integer',
              minimum: 1,
              maximum: 2000,
            },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'sequentialMultilineSummaryActivities',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'sequential-no-summary-activities',
      title: 'Sequential activities without summaries',
      description: 'Runs 20 activities by default without summaries.',
      capabilityTags: ['activities', 'sequencing'],
      expectedEvidence: [
        'The configured number of non-overlapping activity executions in deterministic order.',
        'Activity timeline entries do not display summaries.',
      ],
      input: {
        defaultValue: [20],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Activity count',
              type: 'integer',
              minimum: 1,
              maximum: 2000,
            },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'sequentialNoSummaryActivities',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'sequential-plain-text-activities',
      title: 'Sequential plain text activities',
      description:
        'Runs 20 activities by default with an indexed plain-text summary.',
      capabilityTags: ['activities', 'sequencing'],
      expectedEvidence: [
        'The configured number of non-overlapping activity executions in deterministic order.',
        'Activity summaries range from Activity 1 through the configured count.',
      ],
      input: {
        defaultValue: [20],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Activity count',
              type: 'integer',
              minimum: 1,
              maximum: 2000,
            },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'sequentialPlainTextActivities',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'signal-collector',
      title: 'Signal collector',
      description:
        'Collects signaled items before processing and summarizing them.',
      capabilityTags: ['signals', 'activities', 'timeouts'],
      expectedEvidence: [
        'Item signals followed by activity processing and a completion reason.',
      ],
      input: {
        defaultValue: [{ timeoutSeconds: 30, maxItems: 3 }],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Collector configuration',
              type: 'object',
              properties: {
                timeoutSeconds: { type: 'integer', minimum: 1, maximum: 300 },
                maxItems: { type: 'integer', minimum: 1, maximum: 100 },
              },
              additionalProperties: false,
            },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'signalCollector',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'signal-handlers',
      title: 'Bounded signal handlers',
      description: 'Handles data and completion signals with bounded waits.',
      capabilityTags: ['signals', 'queries', 'timeouts'],
      expectedEvidence: [
        'Signal events, queryable state changes, and completion or timeout evidence.',
      ],
      input: {
        defaultValue: [30],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Signal wait timeout in seconds',
              type: 'integer',
              minimum: 1,
              maximum: 300,
            },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'signalWorkflow',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'slow-nexus-operation',
      title: 'Slow standalone Nexus operation',
      description:
        'Runs a standalone Nexus operation that fails several retryable attempts before completing, so it stays running across multiple long-poll updates.',
      capabilityTags: ['nexus', 'standalone', 'retries', 'terminal-outcome'],
      expectedEvidence: [
        'The operation stays running while the attempt count climbs, then completes with a greeting.',
        'The operation input stays visible on the details page throughout.',
      ],
      setupMarkdown:
        'Each failed attempt is a state change that the details page receives over its long poll while the operation is still running.\n\n- `failedAttempts` sets how many attempts fail before one succeeds. Server retry backoff grows with each attempt.\n- `completionDelaySeconds` delays the successful attempt. Keep it under 10 seconds, the server timeout for a synchronous Nexus request.',
      input: {
        defaultValue: {
          name: 'Temporal',
          failedAttempts: 6,
          completionDelaySeconds: 5,
          note: 'This input should stay visible on the details page until the operation completes.',
        },
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string', minLength: 1 },
            failedAttempts: { type: 'integer', minimum: 0, maximum: 10 },
            completionDelaySeconds: { type: 'integer', minimum: 0, maximum: 9 },
            note: { type: 'string' },
          },
          required: ['name', 'failedAttempts', 'completionDelaySeconds'],
          additionalProperties: false,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: { type: 'object', properties: {} },
      },
      execution: {
        kind: 'standalone-nexus-operation',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        endpoint: 'ui-catalog-slow-nexus',
        service: 'catalog-slow-nexus',
        operation: 'slowGreeting',
        policies: { scheduleToCloseTimeout: '300s' },
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'standalone-activity',
      title: 'Standalone activity',
      description: 'Runs an Activity directly without a Workflow execution.',
      capabilityTags: ['activities', 'standalone', 'terminal-outcome'],
      expectedEvidence: [
        'Standalone Activity details and result are available without a Workflow execution.',
      ],
      input: {
        defaultValue: { name: 'Temporal' },
        schema: {
          type: 'object',
          properties: { name: { type: 'string', minLength: 1 } },
          required: ['name'],
          additionalProperties: false,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: { type: 'object', properties: {} },
      },
      execution: {
        kind: 'standalone-activity',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        activityType: 'standalone-activity',
        timeouts: { scheduleToCloseTimeout: '60s', startToCloseTimeout: '30s' },
        policies: { retryPolicy: { maximumAttempts: 3 } },
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'timer-driven-repetition',
      title: 'Timer-driven repeated activities',
      description: 'Uses durable timers between repeated activity commands.',
      capabilityTags: ['timers', 'activities'],
      expectedEvidence: [
        'Timer events separate each repeated activity execution.',
      ],
      input: {
        defaultValue: [2, 3],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Timer interval in seconds',
              type: 'integer',
              minimum: 1,
              maximum: 300,
            },
            { title: 'Run count', type: 'integer', minimum: 1, maximum: 25 },
          ],
          items: false,
          maxItems: 2,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'scheduleWorkflow',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'worker-crash',
      title: 'Worker crash and recovery',
      description:
        'Exits the Worker process on request, then continues the run on the restarted Worker.',
      capabilityTags: ['updates', 'activities', 'retries', 'workers'],
      expectedEvidence: [
        'The crashWorker update returns that attempt 2 ran on a new Worker.',
        'The run completes after the Worker restarts.',
      ],
      input: {
        defaultValue: [120],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Run duration in seconds',
              type: 'integer',
              minimum: 10,
              maximum: 600,
            },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      setupMarkdown:
        'Start the worker with `pnpm catalog worker` or `pnpm catalog dev`. The command restarts the worker after it exits.\n\nWhile the run waits, send the `crashWorker` update:\n\n```\ntemporal workflow update execute --name crashWorker --workflow-id <workflow id>\n```\n\nThe worker process exits and restarts. The update returns once the crash activity succeeds on the new worker.',
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'workerCrashWorkflow',
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'workflow-feature-tour',
      title: 'Workflow feature tour',
      description:
        'Runs an activity, a timer, a child workflow, and a Nexus operation, accepts updates, and stays open until a close signal arrives.',
      capabilityTags: [
        'activities',
        'timers',
        'child-workflows',
        'nexus',
        'updates',
        'signals',
      ],
      expectedEvidence: [
        'An activity, a fired timer, a completed child workflow, and a completed Nexus operation in workflow history.',
        'Accepted and completed update events for each `add-note` update sent.',
        'A `close` signal followed by workflow completion.',
      ],
      setupMarkdown:
        'The workflow runs every step on its own, then waits for a signal before it completes.\n\n1. Optionally send one or more **updates** named `add-note` with a non-empty string, for example `"hello"`. Updates are accepted at any point while the workflow is running.\n2. Send a **signal** named `close` with no input to complete the workflow.\n\nThe Nexus operation calls the `echo` operation on the `catalog-feature-tour` service through the `ui-catalog` endpoint, which the catalog worker creates automatically in local development. Elsewhere, create it first:\n\n```\ntemporal operator nexus endpoint create --name ui-catalog --target-namespace <namespace> --target-task-queue ui-catalog\n```',
      input: {
        defaultValue: [10],
        schema: {
          type: 'array',
          prefixItems: [
            {
              title: 'Timer duration in seconds',
              type: 'integer',
              minimum: 1,
              maximum: 300,
            },
          ],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'featureTourWorkflow',
        nexusEndpoints: ['ui-catalog'],
      },
      source: { id: 'oss', label: 'OSS' },
    },
    {
      id: 'workflow-patching',
      title: 'Workflow patching',
      description: 'Records patch markers around versioned workflow behavior.',
      capabilityTags: ['patching', 'versioning'],
      expectedEvidence: [
        'Patch markers and version-specific result sections in history.',
      ],
      input: {
        defaultValue: ['catalog-patch'],
        schema: {
          type: 'array',
          prefixItems: [{ title: 'Data ID', type: 'string', minLength: 1 }],
          items: false,
          maxItems: 1,
        },
      },
      startOptions: {
        defaultValue: {},
        schema: {
          type: 'object',
          properties: {
            details: { type: 'string' },
            retryPolicy: {
              type: 'object',
              properties: {
                initialInterval: { type: 'string' },
                backoffCoefficient: { type: 'number', minimum: 1 },
                maximumInterval: { type: 'string' },
                maximumAttempts: { type: 'integer', minimum: 0 },
                nonRetryableErrorTypes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: false,
            },
            searchAttributes: { type: 'object' },
            summary: { type: 'string' },
            workflowStartDelay: { type: 'string' },
            workflowId: { type: 'string', minLength: 1 },
          },
        },
      },
      execution: {
        kind: 'workflow',
        workspaceId: 'shared-workflows',
        namespace: 'default',
        taskQueue: 'ui-catalog',
        workflowType: 'patchWorkflow',
      },
      source: { id: 'oss', label: 'OSS' },
    },
  ],
};
