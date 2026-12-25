import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import api from '../netlify/functions/api.mjs'
import { hash, matches, rand } from '../lib/security.mjs'
const origin =
  process.env.PORTAL_ORIGIN ||
  process.env.URL ||
  'https://coae-x-alumni.netlify.app'
process.env.PORTAL_ORIGIN = origin
test('salted password verification', async () => {
  const temp = rand(16)
  const a = await hash(temp),
    b = await hash(temp)
  assert.notEqual(a, b)
  assert.ok(await matches(temp, a))
  assert.ok(!(await matches('wrong', a)))
})
test('API checks authentication and exact origin', async () => {
  const ctx = { db: { query: async () => [] } }
  for (const [site, status] of [
    [origin, 401],
    ['https://example.org', 403],
  ]) {
    const req = new Request(origin + '/.netlify/functions/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: site },
      body: '{"action":"members"}',
    })
    assert.equal((await api(req, ctx)).status, status)
  }
})
test('temporary users cannot view posts and alumni cannot list private records', async () => {
  for (const temporary of [true, false]) {
    const ctx = { db: { query: async () => [{ admin: false, temporary }] } }
    const req = new Request(origin + '/.netlify/functions/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        action: temporary ? 'list' : 'members',
        staff: false,
      }),
    })
    assert.equal((await api(req, ctx)).status, 403)
  }
})
test('manifest icons and separate staff route', async () => {
  const file = (p) =>
    readFile(new URL('../public/' + p, import.meta.url), 'utf8')
  assert.doesNotMatch(await file('index.html'), /\/admin/)
  assert.match(await file('admin/index.html'), /data-staff/)
  for (const icon of JSON.parse(await file('manifest.webmanifest')).icons)
    assert.ok((await file(icon.src)).length)
})

function post(action, staff = false, cookie = '') {
  return new Request(origin + '/.netlify/functions/api', {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json; charset=utf-8',
      cookie,
    },
    body: JSON.stringify({ action, staff }),
  })
}
test('login page can open without a database query when there is no cookie', async () => {
  const response = await api(post('me'), {
    db: {
      query: async () => {
        throw Error('unexpected DB read')
      },
    },
  })
  assert.deepEqual(await response.json(), { me: null })
})
test('staff and alumni sessions use independent cookies and enforce role', async () => {
  const { digest } = await import('../lib/security.mjs')
  const cookies = '__Host-coae=member-test; __Host-coae-staff=admin-test'
  for (const staff of [true, false]) {
    const response = await api(post('me', staff, cookies), {
      db: {
        query: async (sql, values) => {
          assert.match(sql, /m.admin=\$2/)
          assert.deepEqual(values, [
            digest(staff ? 'admin-test' : 'member-test'),
            staff,
          ])
          return [{ id: 'user', admin: staff }]
        },
      },
    })
    assert.equal((await response.json()).me.admin, staff)
  }
})
test('transient reads recover and failed writes are never replayed', async () => {
  let attempts = 0
  const err = Object.assign(new Error('temporary connection loss'), {
    code: 'ECONNRESET',
  })
  const response = await api(post('me', false, '__Host-coae=sample'), {
    db: {
      query: async () => {
        if (++attempts === 1) throw err
        return [{ id: 'verified', admin: false }]
      },
    },
  })
  assert.equal((await response.json()).me.id, 'verified')
  assert.equal(attempts, 2)
  attempts = 0
  const failure = await api(post('logout'), {
    db: {
      query: async () => {
        attempts++
        throw err
      },
    },
  })
  assert.equal(failure.status, 503)
  assert.equal(attempts, 1)
})
