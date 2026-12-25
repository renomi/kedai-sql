export function example(refundedIds: number[], optedOutIds: number[]) {
  // #region sets-in-ts
  const refunded = new Set(refundedIds)
  const optedOut = new Set(optedOutIds)

  const all = [...refundedIds, ...optedOutIds] //    UNION ALL
  const unique = refunded.union(optedOut) //         UNION
  const both = refunded.intersection(optedOut) //    INTERSECT
  const only = refunded.difference(optedOut) //      EXCEPT
  // #endregion
  return { all, unique, both, only }
}
