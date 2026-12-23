import { neon } from '@neondatabase/serverless'
export default async function () {
  await neon(process.env.DATABASE_URL).query('select cleanup()')
  return new Response(null, { status: 204 })
}
export const config = { schedule: '*/10 * * * *' }
