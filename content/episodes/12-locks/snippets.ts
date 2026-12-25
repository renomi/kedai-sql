import type { Pool } from 'pg'

declare function sendEmail(
  template: string,
  options: { idempotencyKey: string },
): Promise<void>

// #region queue-worker
const CLAIM = `
  UPDATE email_jobs SET status = 'sending', claimed_at = now()
  WHERE id = (
    SELECT id FROM email_jobs
    WHERE status = 'queued' OR (
      -- its worker died
      status = 'sending' AND claimed_at < now() - interval '5 minutes'
    )
    ORDER BY created_at, id LIMIT 1
    FOR UPDATE SKIP LOCKED
  )
  RETURNING id, template`

export async function workOnce(pool: Pool): Promise<boolean> {
  // A short transaction of its own: it ends before the email goes out.
  const { rows } = await pool.query<{ id: string; template: string }>(CLAIM)
  const job = rows[0]
  if (!job) return false

  // The slow part holds no lock. The key makes a second send harmless.
  await sendEmail(job.template, { idempotencyKey: `email-job-${job.id}` })
  const done = `UPDATE email_jobs SET status = 'sent' WHERE id = $1`
  await pool.query(done, [job.id])

  return true
}
// #endregion
