type Customer = {
  nickname: string | null
  full_name: string | null
  handle: string
}

export function example(customer: Customer, avgIdr: string | null) {
  // #region null-types
  // coalesce(nickname, full_name, handle)
  const greeting = customer.nickname ?? customer.full_name ?? customer.handle

  // avg() of no rows is NULL. Keep "unknown" apart from "zero".
  const wrong = Number(avgIdr) // null becomes 0
  const right = avgIdr === null ? null : Number(avgIdr)
  // #endregion
  return { greeting, wrong, right }
}
