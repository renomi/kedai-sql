type Order = {
  id: string
  customerId: string
  totalIdr: number
  createdAt: Date
}

// #region lag-in-ts
export function withHistory(orders: Order[]) {
  const byCustomer = Map.groupBy(orders, (o) => o.customerId) // PARTITION BY

  return [...byCustomer.values()].flatMap((group) => {
    let running = 0

    return group
      .toSorted((a, b) => +a.createdAt - +b.createdAt) // ORDER BY
      .map((order, i, all) => {
        const previous = all[i - 1] // lag()
        running += order.totalIdr // sum() OVER (…)
        const gap = previous && +order.createdAt - +previous.createdAt

        return { ...order, running, hoursSinceLast: gap && gap / 3_600_000 }
      })
  })
}
// #endregion
