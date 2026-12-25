import { DatabaseError, type Pool } from 'pg'

// #region constraint-errors
const MESSAGES: Record<string, string> = {
  customers_email_key: 'This email already has an account.',
  customers_handle_key: 'This handle is taken.',
}

export async function signUp(pool: Pool, email: string, handle: string) {
  try {
    await pool.query('INSERT INTO customers (email, handle) VALUES ($1, $2)', [
      email,
      handle,
    ])

    return { ok: true } as const
  } catch (e) {
    // 23505 = unique_violation. Codes are stable, the message text is not.
    if (e instanceof DatabaseError && e.code === '23505') {
      const message = MESSAGES[e.constraint ?? ''] ?? 'Already in use.'

      return { ok: false, message } as const
    }

    throw e
  }
}
// #endregion
