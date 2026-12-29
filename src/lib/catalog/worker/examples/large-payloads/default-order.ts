import type { OrderDocument } from './workflow.js';

const LINE_ITEM_COUNT = 40;

export const defaultOrder: OrderDocument = {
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
  lineItems: Array.from({ length: LINE_ITEM_COUNT }, (_, index) => ({
    sku: `SKU-${String(index + 1).padStart(5, '0')}`,
    description: `Catalog item ${index + 1} with a deliberately long description so the payload preview truncates`,
    quantity: (index % 4) + 1,
    unitPriceCents: 999 + index * 125,
    tags: ['fragile', 'gift-wrap', `batch-${index % 3}`],
  })),
  notes:
    'Leave at the front desk.\nCall before delivery.\nThis note spans several lines to exercise multiline strings.',
};
