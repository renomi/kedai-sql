import type { Pool } from 'pg'

// #region report-types
type DayRow = {
  day: string
  total: string
}

const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

export async function dailyRevenue(pool: Pool, timeZone: string) {
  const { rows } = await pool.query<DayRow>(
    // to_char returns text, not a Date.
    `SELECT to_char(created_at AT TIME ZONE $1, 'YYYY-MM-DD') AS day,
      sum(total_idr) AS total
    FROM orders
    WHERE status IN ('paid', 'shipped')
    GROUP BY 1
    ORDER BY 1`,
    [timeZone], // 'Asia/Jakarta'
  )

  return rows.map(({ day, total }) => ({
    day,
    total: rupiah.format(Number(total)), // 'Rp 145.000'
  }))
}
// pg turns a DATE into midnight in the server's own zone,
// which can print as the day before.
// #endregion
