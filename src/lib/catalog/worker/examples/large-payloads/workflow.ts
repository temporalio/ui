export type LineItem = {
  sku: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  tags: string[];
};

export type OrderDocument = {
  orderId: string;
  customer: {
    id: string;
    name: string;
    email: string;
    shippingAddress: Record<string, string>;
  };
  lineItems: LineItem[];
  notes: string;
};

export async function largePayloads(
  order: OrderDocument,
  resultRecordCount = 200,
) {
  const totalCents = order.lineItems.reduce(
    (sum, item) => sum + item.quantity * item.unitPriceCents,
    0,
  );

  const fulfillmentRecords = Array.from(
    { length: resultRecordCount },
    (_, index) => {
      const item = order.lineItems[index % order.lineItems.length];
      return {
        recordId: `${order.orderId}-fulfillment-${index}`,
        sku: item?.sku ?? 'unknown',
        warehouse: `warehouse-${(index % 7) + 1}`,
        status: index % 5 === 0 ? 'backordered' : 'allocated',
        attempts: [
          { step: 'reserve', outcome: 'ok', latencyMs: 40 + (index % 17) },
          { step: 'pick', outcome: 'ok', latencyMs: 120 + (index % 31) },
          {
            step: 'pack',
            outcome: index % 11 === 0 ? 'retried' : 'ok',
            latencyMs: 300 + (index % 53),
          },
        ],
        auditLog: `Record ${index} allocated for ${order.customer.name}.\nWarehouse confirmed stock.\nLabel generated.`,
      };
    },
  );

  return {
    orderId: order.orderId,
    customerId: order.customer.id,
    lineItemCount: order.lineItems.length,
    totalCents,
    fulfillmentRecords,
  };
}
