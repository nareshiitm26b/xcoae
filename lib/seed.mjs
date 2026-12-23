import { hash, rand, digest } from './security.mjs'
import { neon } from '@neondatabase/serverless'
const db = neon(process.env.DATABASE_URL),
  code = rand(18)
if (!process.env.START_PASSWORD || !process.env.START_EMAIL)
  throw Error('Provide START_PASSWORD and START_EMAIL')
await db.query(
  "insert into members(email,legal_name,display,admin,pw,setup) values ($1,'Administrator','CoAE X',true,$2,$3)",
  [
    process.env.START_EMAIL.toLowerCase(),
    await hash(process.env.START_PASSWORD),
    digest(code),
  ],
)
console.log('One-time setup code (store privately)', code)
