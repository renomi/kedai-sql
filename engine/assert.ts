/**
 * Returns `value` or throws if nullish. Use only for internal code or content bugs; `message` should identify what
 * failed and where for debugging.
 */
export function invariant<T>(value: T | null | undefined, message: string): T {
  if (value === null || value === undefined) throw new Error(message)

  return value
}
