import { defaultOrder } from './default-order.js';
import { largePayloads } from './workflow.js';
import type { RuntimeJsonDocument } from '../../../browser/types.js';
import type { CatalogExampleDefinition } from '../../registry.js';

const input: RuntimeJsonDocument = {
  defaultValue: [defaultOrder, 200],
  schema: {
    type: 'array',
    prefixItems: [
      { title: 'Order', type: 'object' },
      {
        title: 'Result record count',
        type: 'integer',
        minimum: 1,
        maximum: 2_000,
      },
    ],
    items: false,
    maxItems: 2,
  },
};
const startOptions: RuntimeJsonDocument = {
  defaultValue: {},
  schema: {
    type: 'object',
    properties: { workflowId: { type: 'string', minLength: 1 } },
  },
};

export const catalogExample: CatalogExampleDefinition = {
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
  input,
  startOptions,
  execution: {
    kind: 'workflow',
    workflowType: 'largePayloads',
    workflow: largePayloads,
    activities: {},
  },
};
