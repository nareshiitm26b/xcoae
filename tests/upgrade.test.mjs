import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './local.mjs'
import { provision } from '../lib/seed.mjs'
import { rand } from '../lib/security.mjs'
import { photoStore } from '../lib/photos.js'

test('an expired legacy admin can be recovered privately and a reset revokes access', async (t) => {
  const f = await fixture()
  t.after(() => f.close())
  const { email, db, origin, client } = f
  let cookie = ''
  const call = async (action, body = {}) => {
    const response = await fetch(origin + '/.netlify/functions/api', {
      method: 'POST',
      headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, staff: true, ...body }),
    })
    if (response.ok && response.headers.has('set-cookie'))
      cookie = response.headers.get('set-cookie').split(';')[0]
    return response
  }
  await db.exec("update members set valid_until=now()-interval '1 hour'")
  assert.equal(
    (await call('login', { email, password: f.password })).status,
    403,
  )
  const password = rand(18)
  await provision(client, email, password, true)
  const signed = await call('login', { email, password })
  assert.equal(signed.status, 200)
  assert.equal((await signed.json()).me.temporary, true)
  assert.equal((await call('members')).status, 403)
  assert.equal((await call('register')).status, 403)
  assert.equal((await call('photos', { ids: [1] })).status, 403)
  await db.exec(
    "insert into keys(id,member,pub,counter) select 'sample',id,'test',0 from members",
  )
  await provision(client, email, rand(18), true)
  assert.equal((await call('me').then((r) => r.json())).me, null)
  assert.equal((await client.query('select * from keys')).length, 0)
  assert.equal((await client.query('select setup from members'))[0].setup, null)
})
test('batch requests deduplicate and only reuse unexpired session photos', async () => {
  let calls = []
  const store = photoStore(async (action, { ids }) => {
    assert.equal(action, 'photos')
    calls.push(ids)
    return {
      photos: ids.map((id) => ({
        id,
        image: 'photo' + id,
        expires: new Date(Date.now() + 50000),
      })),
    }
  })
  await Promise.all([1, 2, 3, 4, 4, 5].map(store.get))
  assert.deepEqual(calls, [[1, 2, 3, 4], [5]])
  assert.equal(await store.get(4), 'photo4')
  assert.equal(calls.length, 2)
  store.put(4, 'expired', new Date(0))
  assert.equal(await store.get(4), 'photo4')
  store.clear()
  await store.get(1)
  assert.equal(calls.length, 4)
})
