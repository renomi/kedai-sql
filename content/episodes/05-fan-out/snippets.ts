type Order = {
  id: number
  totalIdr: number
  items: string[]
  shipments: string[]
}

export function example(order: Order) {
  // #region fan-out-ts
  // The join: every item meets every shipment.
  const rows = order.items.flatMap((item) =>
    order.shipments.map((shipment) => ({ ...order, item, shipment })),
  )

  const wrong = rows.reduce((sum, row) => sum + row.totalIdr, 0) // 580000

  // The fix: count each list on its own.
  const right = {
    totalIdr: order.totalIdr, // 145000
    items: order.items.length,
    shipments: order.shipments.length,
  }
  // #endregion
  return { wrong, right }
}
