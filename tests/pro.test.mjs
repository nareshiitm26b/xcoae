import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fixture } from './local.mjs'
import api from '../netlify/functions/api.mjs'
import { digest, rand } from '../lib/security.mjs'
import { validDevice } from '../lib/push.mjs'
test('upgrade preserves existing content and credentials. New writes, profiles and alerts are scoped', async (t) => {
  const f = await fixture(false)
  t.after(() => f.close())
  const q = f.client.query
  const [user, peer] = await q(
    "insert into members(display,legal_name,email,pw,temporary,dob) select 'Member '||i,'Name',i||'@example.test','fixture',false,(now() at time zone 'Asia/Kolkata')::date-interval '20 years' from generate_series(1,2) i returning id",
  )
  const tokens = [rand(), rand()]
  for (const [i, u] of [user, peer].entries())
    await q('insert into sessions(token,member,version) values($1,$2,1)', [
      digest(tokens[i]),
      u.id,
    ])
  await q(
    "insert into content(author,body,expires) select $1,'Example '||n,now()+interval '2 days' from generate_series(1,35) n",
    [peer.id],
  )
  await q("insert into reactions(item,member,kind) values(35,$1,'like')", [
    user.id,
  ])
  await q(
    "insert into keys(id,pub,member,counter) values('virtual','test',$1,1)",
    [peer.id],
  )
  const snapshot = () =>
    Promise.all(
      [
        'select id,email,pw,dob,version from members order by id',
        'select id,author,body,expires from content order by id',
        'select * from sessions order by token',
        'select * from keys',
        'select * from reactions',
      ].map((s) => q(s)),
    )
  const before = await snapshot(),
    migration = await readFile('migrations/1.2.sql', 'utf8')
  await f.db.exec(migration)
  await f.db.exec(migration)
  const astra = await readFile('migrations/1.3.sql', 'utf8')
  await f.db.exec(astra)
  await f.db.exec(astra)
  assert.deepEqual(await snapshot(), before)
  const call = async (action, args = {}, i = 0, status = 200) => {
    const response = await api(
      new Request(f.origin + '/.netlify/functions/api', {
        method: 'POST',
        headers: {
          origin: f.origin,
          'Content-Type': 'application/json',
          cookie: '__Host-coae=' + (tokens[i] || 'absent'),
        },
        body: JSON.stringify({ action, ...args }),
      }),
      { db: f.client, ip: 'test' },
    )
    assert.equal(response.status, status, action + ' ' + response.status)
    return response.json()
  }
  const start = await call('start', { home: true })
  assert.equal(start.rows.length, 30)
  assert.equal(start.rows[0].id, 35)
  assert.equal(start.rows[0].likes, 1)
  assert.equal(start.rows[0].display, 'Member 2')
  assert.equal((await call('list', { before: 6 })).rows.length, 5)
  await call('list', {}, 2, 401)
  await call('write', { body: ' ' }, 0, 400)
  const payload = { body: 'Test message', requestId: crypto.randomUUID() }
  await call('write', payload, 2, 401)
  await call('pulse', { room: 1 }, 2, 401)
  await f.db.exec('update members set temporary=true where not admin')
  await call('write', payload, 0, 403)
  await f.db.exec('update members set temporary=false where not admin')
  const item = await call('write', payload)
  const [quota] = await q('select hits from limits where bucket=$1', [
    digest('post' + user.id),
  ])
  assert.equal(quota.hits, 1)
  assert.equal((await call('write', payload)).id, item.id)
  assert.equal((await q('select count(*)::int as n from content'))[0].n, 36)
  await call('revise', { id: item.id, body: 'No' }, 1, 403)
  await call('revise', { id: item.id, body: 'Updated' })
  await call('write', { body: 'Reply', parent: item.id }, 1)
  const post = (await call('list', { id: item.id })).rows[0]
  assert.equal(post.body, 'Updated')
  assert.equal(post.replies, 1)
  const thread = await call('list', { parent: item.id, thread: true })
  assert.equal(thread.original.id, item.id)
  assert.equal(thread.original.body, 'Updated')
  assert.equal(thread.rows.length, 1)
  const reply = thread.rows[0]
  assert.ok(Date.parse(reply.expires) <= Date.parse(post.expires))
  await call('logo', { room: 1, photo: null }, 1, 403)
  const tag = user.id.replaceAll('-', '').slice(0, 12)
  const msg = await call(
    'write',
    { room: 1, body: '@' + tag + ':Member_1 Hello' },
    1,
  )
  await call('write', { body: 'No', room: 2, quoted: msg.id }, 0, 400)
  const echo = await call('write', { body: 'Yes', room: 1, quoted: msg.id })
  assert.equal(echo.quote.id, msg.id)
  await call('typing', { room: 1 }, 1)
  const changes = await call('updates', { after: 35, visible: [35, 34] })
  assert.equal(changes.rows[0].id, item.id)
  assert.ok('35' in changes.visible)
  const pulse = await call('pulse', { room: 1, after: msg.id })
  assert.equal(pulse.rows[0].quote.id, msg.id)
  assert.deepEqual(pulse.typing, ['Member 2'])
  assert.equal((await call('alerts')).birthdays.length, 0)
  await call('preferences', { ...start.me.preferences, shareBirthday: true }, 1)
  const alerts = await call('alerts')
  assert.equal(alerts.birthdays.length, 1)
  assert.equal(alerts.birthdays[0].dob, undefined)
  assert.ok(alerts.events.find((e) => e.kind === 'mentions'))
  await call('preferences', {
    ...start.me.preferences,
    mentions: false,
    birthdays: false,
  })
  const muted = await call('alerts')
  assert.equal(muted.birthdays.length, 0)
  assert.equal(
    muted.events.some((e) => e.id === msg.id),
    false,
  )
  await call('profile', { display: 'Public', bio: 'Bio', phone: '1234567890' })
  await call(
    'profile',
    { display: 'Public', bio: 'Bio', email: 'change@example.test' },
    0,
    400,
  )
  const card = async (i = 1) =>
    (await call('memberCard', { id: user.id }, i)).member
  await call('memberCard', { id: user.id }, 2, 401)
  assert.equal((await card()).phone, null)
  assert.equal((await card()).dob, null)
  assert.equal((await card(0)).phone, '1234567890')
  const privacy = {
    display: 'Public',
    bio: 'Bio',
    showDob: true,
    showPhone: false,
  }
  await call('profile', privacy)
  assert.equal((await card()).dob, start.me.dob)
  assert.equal((await card()).phone, null)
  await call('profile', { ...privacy, showPhone: true })
  await call('preferences', start.me.preferences)
  const shared = await card()
  assert.equal(shared.phone, '1234567890')
  assert.equal(shared.dob, start.me.dob)
  assert.deepEqual(Object.keys(shared).sort(), [
    'bio',
    'display',
    'dob',
    'id',
    'phone',
    'portrait',
  ])
  await call('profile', { ...privacy, showDob: false })
  assert.equal((await card()).phone, null)
  assert.equal((await card()).dob, null)
  for (const person of [
    (await call('person', { id: user.id }, 1)).person,
    ...(await call('people', {}, 1)).people,
  ]) {
    for (const k of [
      'email',
      'phone',
      'dob',
      'pw',
      'preferences',
      'legal_name',
    ])
      assert.ok(!(k in person))
  }
  await call('portrait', { photo: 'bad' }, 0, 400)
  await call('subscribe', { device: null })
  assert.equal((await call('device')).enabled, false)
  assert.equal(
    validDevice({ endpoint: 'https://example.test', keys: {} }),
    false,
  )
})
test('session-bound notification subscriptions and maintenance', async (t) => {
  const { generateVAPIDKeys } = await import('web-push')
  const { maintain } = await import('../lib/maintenance.mjs')
  const f = await fixture()
  t.after(() => f.close())
  const temp = generateVAPIDKeys()
  process.env.VAPID_PUBLIC_KEY = temp.publicKey
  process.env.VAPID_PRIVATE_KEY = temp.privateKey
  process.env.VAPID_SUBJECT = 'mailto:test@example.test'
  t.after(() => {
    for (const k of ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'])
      delete process.env[k]
  })
  const token = rand()
  await f.db.query('update members set temporary=false')
  await f.db.query(
    'insert into sessions(token,member,version) select $1,id,version from members',
    [digest(token)],
  )
  const call = async (action, device) =>
    api(
      new Request(f.origin + '/.netlify/functions/api', {
        method: 'POST',
        headers: {
          origin: f.origin,
          'Content-Type': 'application/json',
          cookie: '__Host-coae-staff=' + token,
        },
        body: JSON.stringify({ action, device, staff: true }),
      }),
      { db: f.client, ip: 'test' },
    )
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/test-only',
    keys: { auth: rand(16), p256dh: rand(65) },
  }
  assert.equal(
    (
      await call('subscribe', {
        ...subscription,
        endpoint: 'https://example.test/',
      })
    ).status,
    400,
  )
  assert.equal((await call('subscribe', subscription)).status, 200)
  const state = await (await call('device')).json()
  assert.deepEqual(state, { key: temp.publicKey, enabled: true })
  await f.db.exec(
    "insert into security_events(member,event,created) select id,'test',now()-interval '8 days' from members",
  )
  await maintain(f.client)
  assert.equal(
    (await f.client.query('select * from security_events')).length,
    0,
  )
  await call('logout')
  assert.equal((await f.client.query('select * from devices')).length, 0)
})
