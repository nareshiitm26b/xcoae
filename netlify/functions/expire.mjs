import { birthdayPush } from '../../lib/push.mjs'
import { deployment } from '../../lib/release.mjs'
import { maintain } from '../../lib/maintenance.mjs'
import { neon } from '@neondatabase/serverless'
export default async function () {
  if (deployment.context !== 'production')
    return new Response(null, { status: 204 })
  const db = neon(process.env.DATABASE_URL)
  await maintain(db)
  // Existing ten-minute schedule. 03:30 UTC is 09:00 in India.
  const now = new Date()
  if (
    (now.getUTCHours() === 3 && now.getUTCMinutes() >= 30) ||
    (now.getUTCHours() === 4 && now.getUTCMinutes() < 30)
  ) {
    const origin = new URL(process.env.PORTAL_ORIGIN || process.env.URL).origin
    await birthdayPush((sql, ...values) => db.query(sql, values), origin)
  }
  return new Response(null, { status: 204 })
}
export const config = { schedule: '*/10 * * * *' }
