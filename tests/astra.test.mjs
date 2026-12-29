import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './local.mjs'
import api from '../netlify/functions/api.mjs'
import { digest, rand } from '../lib/security.mjs'
import { birthdayPush, deliver, identity } from '../lib/push.mjs'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { photoStore } from '../lib/photos.js'
async function sample(t) {
  const f = await fixture()
  t.after(() => f.close())
  const q = (sql, ...v) => f.client.query(sql, v)
  const [author, reader] = await q(
    "insert into members(display,email,legal_name,pw,temporary,dob) select 'Demo '||i,i||'@example.invalid','Demo','test',false,(now() at time zone 'Asia/Kolkata')::date from generate_series(1,2) i returning id",
  )
  const token = rand()
  await q(
    'insert into sessions(token,member,version) values($1,$2,1),($3,$4,1)',
    digest(token),
    author.id,
    digest(rand()),
    reader.id,
  )
  async function call(action, params = {}, status = 200) {
    const waits = []
    const res = await api(
      new Request(f.origin + '/.netlify/functions/api', {
        method: 'POST',
        headers: {
          origin: f.origin,
          'Content-Type': 'application/json',
          cookie: '__Host-coae=' + token,
        },
        body: JSON.stringify({ action, ...params }),
      }),
      { db: f.client, ip: 'test', waitUntil: (p) => waits.push(p) },
    )
    await Promise.all(waits)
    const data = await res.json()
    assert.equal(res.status, status, action + ' ' + (data.error || ''))
    return [data, res.headers.get('Server-Timing')]
  }
  return { q, author, reader, call }
}
test('albums save atomically, stay out of feeds, batch by slide and delete with the parent', async (t) => {
  const { q, call } = await sample(t)
  const images = Array.from(
    { length: 8 },
    (_, i) =>
      'data:image/jpeg;base64,' +
      Buffer.concat([
        Buffer.from([255, 216, 255]),
        Buffer.alloc(28, i),
      ]).toString('base64'),
  )
  const draft = {
    images,
    body: 'Example gallery',
    requestId: crypto.randomUUID(),
  }
  await call('write', { images: [...images, images[0]] }, 400)
  await call('write', { images: [images[0], 'bad'] }, 400)
  const [saved, timing] = await call('write', draft)
  assert.equal(saved.photoCount, 8)
  assert.ok(timing.includes('db1;') && !timing.includes('db2;'))
  assert.equal((await call('write', draft))[0].id, saved.id)
  const [feed] = await call('list')
  assert.equal(feed.rows.length, 1)
  assert.equal(feed.rows[0].photoCount, 8)
  assert.ok(!JSON.stringify(feed).includes('base64'))
  const store = photoStore(async (a, b) => (await call(a, b))[0])
  assert.deepEqual(
    await Promise.all(
      [saved.id, saved.id + ':2', saved.id + ':7'].map(store.get),
    ),
    [images[0], images[2], images[7]],
  )
  await call('photos', { ids: [saved.id], slots: [8] }, 400)
  assert.equal((await q('select count(*)::int as n from album_photos'))[0].n, 7)
  await call('remove', { id: saved.id })
  assert.equal((await q('select count(*)::int as n from album_photos'))[0].n, 0)
})
test('device identity persists and birthday delivery respects sharing, preferences, and one reminder per day', async (t) => {
  const { q, reader, author } = await sample(t)
  const origin = 'https://example.invalid'
  const key = await identity(q, origin)
  assert.equal(key.publicKey, (await identity(q, origin)).publicKey)
  assert.equal(key.publicKey.length, 87)
  const keys = JSON.stringify({ p256dh: rand(65), auth: rand(16) })
  await q(
    "insert into devices(endpoint,session_token,keys) select 'https://fcm.googleapis.com/fcm/send/synthetic',token,$1::jsonb from sessions where member=$2",
    keys,
    reader.id,
  )
  const events = [],
    send = async (sub, text) => {
      events.push(JSON.parse(text))
    }
  await birthdayPush(q, origin, send)
  assert.equal(events.length, 0)
  await q(
    `update members set preferences='{"shareBirthday":true}' where id=$1`,
    author.id,
  )
  await q(
    `update members set preferences='{"birthdays":false}' where id=$1`,
    reader.id,
  )
  await birthdayPush(q, origin, send)
  assert.equal(events.length, 0)
  await q("update members set preferences='{}' where id=$1", reader.id)
  await birthdayPush(q, origin, send)
  await birthdayPush(q, origin, send)
  assert.deepEqual(events, [{ kind: 'birthdays', staff: false }])
  await deliver(q, author.id, { body: 'Private text' }, origin, send)
  await deliver(q, author.id, { room: 1 }, origin, send)
  assert.deepEqual(events.slice(1), [
    { kind: 'posts', staff: false },
    { kind: 'groups', staff: false },
  ])
  await q("update sessions set expires=now()-interval '1 hour'")
  await deliver(q, author.id, { room: 1 }, origin, send)
  assert.equal(events.length, 3)
})
test('background service worker shows private notifications and opens each portal', async () => {
  const events = {},
    shown = [],
    opened = []
  const self = {
    addEventListener: (k, fn) => (events[k] = fn),
    registration: { showNotification: async (t, opts) => shown.push(opts) },
    clients: {
      matchAll: async () => [],
      openWindow: async (path) => opened.push(path),
    },
  }
  vm.runInNewContext(await readFile('public/sw.js', 'utf8'), { self, URL })
  for (const staff of [true, false]) {
    for (const kind of [
      'posts',
      'groups',
      'birthdays',
      'mentions',
      'security',
    ]) {
      let done
      events.push({
        data: { json: () => ({ kind, staff }) },
        waitUntil: (p) => (done = p),
      })
      await done
      assert.ok(shown.at(-1).body)
      events.notificationclick({
        notification: { data: shown.at(-1).data, close() {} },
        waitUntil: (p) => (done = p),
      })
      await done
      assert.equal(opened.at(-1), staff ? '/admin/#alerts' : '/#alerts')
    }
  }
})
