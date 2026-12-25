type Statement = {
  text: string
  /** Start offset of `text` in the source SQL. */
  start: number
}

const DOLLAR_TAG = /^\$(?:[A-Za-z_]\w*)?\$/

/**
 * Advances past a quoted literal, identifier, dollar-quoted block, or comment starting at `i`; returns `i` unchanged if
 * none starts there.
 */
export function skipOpaque(sql: string, i: number): number {
  const two = sql.slice(i, i + 2)

  if (two === '--') {
    const end = sql.indexOf('\n', i)

    return end === -1 ? sql.length : end
  }

  if (two === '/*') {
    let depth = 1
    let j = i + 2

    while (j < sql.length && depth > 0) {
      const pair = sql.slice(j, j + 2)
      if (pair === '/*') depth++
      if (pair === '*/') depth--

      j += pair === '/*' || pair === '*/' ? 2 : 1
    }

    return j
  }

  const ch = sql[i]

  if (ch === "'" || ch === '"') {
    const escapes = ch === "'" && /[eE]/.test(sql[i - 1] ?? '') && !/\w/.test(sql[i - 2] ?? '')
    let j = i + 1

    while (j < sql.length) {
      if (escapes && sql[j] === '\\') j += 2
      else if (sql[j] !== ch) j++
      else if (sql[j + 1] === ch) j += 2
      else return j + 1
    }

    return sql.length
  }

  if (ch === '$') {
    const tag = DOLLAR_TAG.exec(sql.slice(i))?.[0]

    if (tag) {
      const end = sql.indexOf(tag, i + tag.length)

      return end === -1 ? sql.length : end + tag.length
    }
  }

  return i
}

/** Strips SQL comments so comment text cannot satisfy query text rules. */
export function stripComments(sql: string): string {
  let out = ''
  let i = 0

  while (i < sql.length) {
    const end = skipOpaque(sql, i)

    if (end === i) out += sql[i++]
    else {
      const isComment = sql.startsWith('--', i) || sql.startsWith('/*', i)
      out += isComment ? ' ' : sql.slice(i, end)
      i = end
    }
  }

  return out
}

/** Splits a script on top-level semicolons, matching psql behavior. */
export function splitStatements(sql: string): Statement[] {
  const out: Statement[] = []
  let from = 0

  const push = (to: number) => {
    const raw = sql.slice(from, to)
    if (stripComments(raw).trim() === '') return

    let lead = 0

    while (lead < raw.length) {
      const end = skipOpaque(raw, lead)
      const isComment = raw.startsWith('--', lead) || raw.startsWith('/*', lead)
      if (isComment) lead = end
      else if (/\s/.test(raw.charAt(lead))) lead++
      else break
    }

    out.push({ text: raw.slice(lead).trimEnd(), start: from + lead })
  }

  let i = 0

  while (i < sql.length) {
    const end = skipOpaque(sql, i)

    if (end !== i) {
      i = end
      continue
    }

    if (sql[i] === ';') {
      push(i)
      from = i + 1
    }

    i++
  }

  push(sql.length)

  return out
}

export const lineAt = (sql: string, offset: number): number => sql.slice(0, Math.max(0, offset)).split('\n').length
