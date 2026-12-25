import { hash, rand } from './security.mjs'
import { neon } from '@neondatabase/serverless'

export async function provision(db, address, password, reset = false) {
  const email = address?.trim().toLowerCase()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    throw Error('Provide a valid START_EMAIL.')
  if (!password || password.trim().length < 12 || password.length > 160)
    throw Error('Use a temporary password of 12–160 characters.')
  const sql = reset
    ? `with target as (
    update members set pw=$2, temporary=true, valid_until=now()+interval '7 days',
    setup=null, version=version+1 where admin and active and email=$1 returning id
  ), revoked as (delete from keys where member in(select id from target)),
  removed as (delete from challenges where member in(select id from target))
  select id from target`
    : `insert into members(email,legal_name,display,admin,pw)
   select $1,'Administrator','XCoAE',true,$2 where not exists(select 1 from members where admin)
   returning id`
  const rows = await db.query(sql, [email, await hash(password)])
  if (!rows.length)
    throw Error(
      reset
        ? 'No matching active admin.'
        : 'An administrator already exists. No change made.',
    )
}
if (import.meta.main) {
  const { DATABASE_URL, START_EMAIL, START_PASSWORD } = process.env
  if (!DATABASE_URL) throw Error('Set DATABASE_URL in a private terminal.')
  const reset = process.argv[2] === '--reset'
  if (process.argv.length > (reset ? 3 : 2))
    throw Error('Use node lib/seed.mjs [--reset]')
  const password = START_PASSWORD || rand(18)
  await provision(neon(DATABASE_URL), START_EMAIL, password, reset)
  console.log(
    'Admin ' +
      (reset ? 'reset' : 'created') +
      '. Temporary password expires in seven days.',
  )
  if (!START_PASSWORD)
    console.log('Temporary password (store privately):', password)
}
