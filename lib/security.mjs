import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
export const rand = (n = 32) => randomBytes(n).toString('base64url')
export const digest = (value) =>
  createHash('sha256').update(value).digest('hex')
const derive = promisify(scrypt)
let running = 0
export async function hash(password, salt = rand(16)) {
  if (running >= 4)
    throw Object.assign(new Error('Please retry sign-in in a moment.'), {
      status: 429,
    })
  running++
  try {
    const result = await derive(password, salt, 64, {
      N: 131072,
      r: 8,
      p: 1,
      maxmem: 192 * 1024 * 1024,
    })
    return salt + '.' + result.toString('base64url')
  } finally {
    running--
  }
}
export async function matches(password, stored) {
  const got = await hash(password, stored.split('.')[0])
  return (
    got.length === stored.length &&
    timingSafeEqual(Buffer.from(got), Buffer.from(stored))
  )
}
