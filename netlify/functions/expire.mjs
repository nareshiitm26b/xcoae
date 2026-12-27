import { deployment } from '../../lib/release.mjs'
import { maintain } from '../../lib/maintenance.mjs'
import { neon } from '@neondatabase/serverless'
export default async function () {
  if (deployment.context !== 'production')
    return new Response(null, { status: 204 })
  await maintain(neon(process.env.DATABASE_URL))
  return new Response(null, { status: 204 })
}
export const config = { schedule: '*/10 * * * *' }
