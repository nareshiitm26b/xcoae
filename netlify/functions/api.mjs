import { deployment } from '../../lib/release.mjs'
import { previewConnection } from '../../lib/preview.mjs'
import {
  tagSQL,
  profileFields,
  infoSQL,
  startSQL,
  sessionViewer,
  timeline,
  writeSQL,
  categories,
  prefs,
  handle,
  alertsSQL,
  birthdaysSQL,
} from '../../lib/activity.mjs'
import { deliver, identity, validDevice } from '../../lib/push.mjs'
let cachedClient, cachedURL
function database() {
  let value = process.env.DATABASE_URL
  if (deployment.context === 'deploy-preview') {
    try {
      value = previewConnection(process.env.XCOAE_PREVIEW_DATABASE_URL || value)
    } catch {
      check(
        false,
        'Isolated preview database unavailable. Check the preview configuration.',
        503,
      )
    }
  }
  if (!cachedClient || cachedURL !== value) {
    cachedClient = neon(value)
    cachedURL = value
  }
  return cachedClient
}
function mini(photo) {
  check(
    typeof photo === 'string' &&
      photo.length <= 36000 &&
      /^data:image\/(webp;base64,UklGR|jpeg;base64,\/9j\/)[A-Za-z0-9+/]+={0,2}$/.test(
        photo,
      ) &&
      photo.length > 50,
    'Choose a smaller profile photo.',
  )
  return photo
}
import { neon } from '@neondatabase/serverless'
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server'
import { rand, digest, hash, matches } from '../../lib/security.mjs'
// A canonical origin is shared by both portals. Never trust a caller-supplied Host as the RP ID.
function portalURL(ctx) {
  check(
    ['production', 'deploy-preview', 'dev', 'local'].includes(
      deployment.context,
    ),
    'Use the pull request preview or the main website.',
    403,
  )
  const value =
    deployment.context === 'deploy-preview'
      ? deployment.origin
      : process.env.PORTAL_ORIGIN || process.env.URL || ctx.site?.url
  check(value, 'Set PORTAL_ORIGIN to the published site address.', 503)
  const site = new URL(value)
  check(
    site.protocol === 'https:' ||
      (site.protocol === 'http:' && site.hostname === 'localhost'),
    'HTTPS required.',
    503,
  )
  return site
}
function check(ok, msg = 'Check the details and try again.', status = 400) {
  if (!ok) throw Object.assign(new Error(msg), { status })
}
function str(v, n, optional = false) {
  check(
    typeof v === 'string' &&
      v.trim().length <= n &&
      (optional || v.trim()) &&
      !v.includes('\0'),
  )
  return v.trim()
}
function email(v) {
  let x = str(v, 254).toLowerCase()
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x), 'Enter a valid email.')
  return x
}
function number(n) {
  check(Number.isSafeInteger(n) && n > 0 && n < 2147483647)
  return n
}
function password(v) {
  check(
    typeof v === 'string' && v.length <= 160 && v.trim().length > 0,
    'Enter your password.',
  )
  return v
}
const denied =
  'Check your admin email and password. If the temporary password expired, ask the site owner to reset it.'
const unavailable =
  'The database is temporarily unavailable. Try again in a moment.'
function connectionIssue(error) {
  return (
    [
      'ECONNRESET',
      'ECONNREFUSED',
      'ETIMEDOUT',
      'EAI_AGAIN',
      '57P01',
      '57P03',
      '53300',
    ].includes(error.code) ||
    /^08/.test(error.code || '') ||
    /fetch failed|error connecting|connection terminated|connection timeout|connection ended|timeout exceeded when trying to connect/i.test(
      error.message,
    )
  )
}
async function run(db, sql, values) {
  try {
    return await db.query(sql, values)
  } catch (error) {
    // Only retry reads. A write might already have committed before a disconnect.
    if (!connectionIssue(error) || !/^select /i.test(sql)) throw error
    await new Promise((resolve) => setTimeout(resolve, 350))
    return db.query(sql, values)
  }
}
const pub = (m) => ({
  id: m.id,
  display: m.display,
  batch: m.batch,
  bio: m.bio,
  temporary: m.temporary,
  admin: m.admin,
  email: m.email,
  phone: m.phone || '',
  dob: m.dob instanceof Date ? m.dob.toISOString().slice(0, 10) : m.dob || '',
  portrait: m.portrait,
  preferences: prefs(m.preferences),
  showPhone: m.preferences?.showPhone === true,
  showDob: m.preferences?.showDob === true,
})
export default async function api(req, ctx) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  }
  const start = performance.now(),
    times = []
  const reply = (data) => {
    headers['Server-Timing'] = [
      ...times.map((ms, i) => 'db' + (i + 1) + ';dur=' + ms),
      'handler;dur=' + (performance.now() - start).toFixed(1),
    ].join(', ')
    return Response.json(data, { headers })
  }
  let cookie = '__Host-coae'
  const setToken = (value, age) => {
    headers['Set-Cookie'] =
      cookie +
      '=' +
      value +
      '; Max-Age=' +
      age +
      '; Path=/; HttpOnly; Secure; SameSite=Strict'
  }
  try {
    const { origin, hostname: rpID } = portalURL(ctx)
    check(
      req.headers.get('origin') === origin &&
        new URL(req.url).origin === origin,
      'Open the portal at ' + origin + ' to continue.',
      403,
    )
    check(
      req.method === 'POST' &&
        req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ===
          'application/json',
      'Request not allowed.',
      403,
    )
    const raw = await req.text()
    check(raw.length < 3000000, 'Choose fewer or smaller photos.')
    let b
    try {
      b = JSON.parse(raw)
    } catch {
      check(false, 'Invalid request.')
    }
    check(b && typeof b === 'object' && !Array.isArray(b))
    const { action: a } = b
    const staff = b.staff === true
    if (staff) cookie = '__Host-coae-staff'
    const rawToken = (req.headers.get('cookie') || '')
      .split(';')
      .map((t) => t.trim())
      .find((t) => t.startsWith(cookie + '='))
      ?.slice(cookie.length + 1)
    if (deployment.context === 'deploy-preview') database()
    if (['start', 'me'].includes(a) && !rawToken) return reply({ me: null })
    check(
      ctx.db ||
        process.env.DATABASE_URL ||
        deployment.context === 'deploy-preview',
      unavailable,
      503,
    )
    const db = ctx.db || database()
    const q = async (s, ...v) => {
        const t = performance.now()
        try {
          return await run(db, s, v)
        } finally {
          times.push((performance.now() - t).toFixed(1))
        }
      },
      one = async (...args) => (await q(...args))[0]
    const token = digest(rawToken || '')
    async function notify(id, event) {
      const task = deliver(q, id, event, origin).catch(() =>
        console.warn('Push delivery unavailable'),
      )
      if (ctx.waitUntil) ctx.waitUntil(task)
      else await task
    }
    async function security(id, event) {
      await q(
        'insert into security_events(member,event) values($1,$2)',
        id,
        event,
      )
        .then(() => notify(id, { security: true }))
        .catch(() => console.warn('Security activity unavailable'))
    }
    if (a === 'start') {
      const user = await one(startSQL, token, staff, b.home === true)
      if (!user) {
        setToken('', 0)
        return reply({ me: null })
      }
      return reply({ me: pub(user), info: user.info, rows: user.feed })
    }
    const limit = async (key, max, seconds) => {
      const row = await one(
        "insert into limits(bucket,expires) values($1,now()+$2::int*interval '1 second') on conflict(bucket) do update set hits=case when limits.expires<=now() then 1 else limits.hits+1 end,expires=case when limits.expires<=now() then excluded.expires else limits.expires end returning hits",
        digest(key),
        seconds,
      )
      check(
        row.hits <= max,
        'Too many attempts. Please wait and try again.',
        429,
      )
    }
    async function sign(m) {
      const value = rand()
      const session = await one(
        `with issued as (
        insert into sessions(token,member,version,expires)
        select $1,id,version,case when temporary then now()+interval '15 minutes' else now()+interval '7 days' end
        from members where id=$2 and version=$3 and active and admin=$4 and temporary=$5 and (not temporary or valid_until>now())
        returning member
      ), recorded as (insert into security_events(member,event) select member,$6 from issued where not $5::boolean)
      select member from issued`,
        digest(value),
        m.id,
        m.version,
        staff,
        m.temporary,
        a === 'authEnd' ? 'Passkey sign-in' : 'Password sign-in',
      )
      check(session, 'Sign-in details changed. Please try again.', 403)
      setToken(value, m.temporary ? 900 : 604800)
      if (!m.temporary) await notify(m.id, { security: true })
      return reply({ me: pub(m) })
    }
    async function challenge(kind, options, member = null) {
      const id = rand()
      await q(
        'insert into challenges(id,kind,challenge,member) values($1,$2,$3,$4)',
        digest(id),
        kind,
        options.challenge,
        member,
      )
      return reply({ id, options })
    }
    async function consume(kind, member = null) {
      const c = await one(
        'delete from challenges where id=$1 and kind=$2 and member is not distinct from $3::uuid and expires>now() returning challenge',
        digest(str(b.id, 100)),
        kind,
        member,
      )
      check(c, 'Passkey request expired. Please try again.')
      return {
        expectedChallenge: c.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
      }
    }
    if (a === 'logout') {
      await q('delete from sessions where token=$1', token)
      setToken('', 0)
      return reply({})
    }
    if (['authStart', 'authEnd'].includes(a))
      await limit('auth:' + ctx.ip, 90, 600)
    if (a === 'login') {
      const id = email(b.email),
        pw = password(b.password)
      const attempt = await one(
        `with traffic as (
        insert into limits(bucket,expires) values($1,now()+interval '600 seconds')
        on conflict(bucket) do update set hits=case when limits.expires<=now() then 1 else limits.hits+1 end,expires=case when limits.expires<=now() then excluded.expires else limits.expires end returning hits
      ), account as (
        insert into limits(bucket,expires) select $2,now()+interval '600 seconds' from traffic where hits<=90
        on conflict(bucket) do update set hits=case when limits.expires<=now() then 1 else limits.hits+1 end,expires=case when limits.expires<=now() then excluded.expires else limits.expires end returning hits
      )
      select account.hits, (select row_to_json(candidate) from (select id,display,email,admin,temporary,pw,version,dob::text,batch,bio,phone,preferences,portrait from members where email=$3 and active and admin=$4 and (not temporary or valid_until>now())) candidate) as candidate from account`,
        digest('auth:' + ctx.ip),
        digest('login:' + ctx.ip + ':' + id),
        id,
        staff,
      )
      check(
        attempt && attempt.hits <= 10,
        'Too many attempts. Please wait and try again.',
        429,
      )
      const m = attempt.candidate
      const correct = await matches(
        pw,
        m?.pw || '0000000000000000000000.' + '0'.repeat(86),
      )
      check(
        m && correct,
        staff
          ? denied
          : 'Check your alumni email and password. For an expired invitation, ask for a reset.',
        403,
      )
      return sign(m)
    }
    const loginKind = staff ? 'login:admin' : 'login:alumni'
    if (a === 'authStart')
      return challenge(
        loginKind,
        await generateAuthenticationOptions({
          rpID,
          timeout: 90000,
          userVerification: 'required',
        }),
      )
    if (a === 'authEnd') {
      const expected = await consume(loginKind),
        r = b.response
      const m = await one(
        'select m.*,k.pub,k.counter from keys k join members m on k.member=m.id where k.id=$1 and m.active and not m.temporary and m.admin=$2',
        str(r?.id, 1500),
        b.staff === true,
      )
      check(
        m,
        'Choose a passkey for this ' +
          (staff ? 'admin' : 'alumni') +
          ' account, or sign in with your password and add one under Profile → Security.',
        403,
      )
      if (r.response?.userHandle != null)
        check(
          r.response.userHandle === Buffer.from(m.id).toString('base64url'),
          'Passkey account mismatch.',
          403,
        )
      const result = await verifyAuthenticationResponse({
        ...expected,
        response: r,
        credential: {
          id: r.id,
          publicKey: new Uint8Array(Buffer.from(m.pub, 'base64url')),
          counter: Number(m.counter),
        },
      }).catch(() => null)
      check(result?.verified, 'Passkey verification failed.', 403)
      check(
        await one(
          'update keys set counter=$1 where id=$2 and counter=$3 returning id',
          result.authenticationInfo.newCounter,
          r.id,
          m.counter,
        ),
        'Retry passkey sign-in.',
      )
      return sign(m)
    }
    if (a === 'write') {
      check(!(b.room && b.parent))

      const body = str(b.body, b.room ? 1000 : 2000, true),
        images = b.images ?? (b.image ? [b.image] : [])
      check(
        Array.isArray(images) && images.length <= 8 && !(b.images && b.image),
        'Choose up to eight photos.',
      )
      const image = images[0] ?? null,
        extras = JSON.stringify(images.slice(1))
      for (const image of images) {
        check(
          typeof image === 'string' &&
            image.length <= 480000 &&
            /^data:image\/(?:webp;base64,UklGR|jpeg;base64,\/9j\/)[A-Za-z0-9+/]+={0,2}$/.test(
              image,
            ),
          'Invalid or oversized photo.',
        )
        const bytes = Buffer.from(image.split(',')[1], 'base64')
        check(
          bytes.length > 12 &&
            (image.startsWith('data:image/jpeg;')
              ? bytes[0] === 255 && bytes[1] === 216
              : bytes.toString('ascii', 8, 12) === 'WEBP'),
          'Invalid photo format.',
        )
      }
      check(image || body, 'Write a message or attach a photo.')
      const parent = b.parent ? number(b.parent) : null,
        room = b.room ? number(b.room) : null,
        quoted = b.quoted ? number(b.quoted) : null
      check(!quoted || parent || room)
      const key = b.requestId ? str(b.requestId, 36) : null
      let row = await one(
        writeSQL,
        token,
        body,
        image,
        room,
        parent,
        staff,
        key,
        quoted,
        extras,
      )
      const m = row?.actor
      check(m && m.admin === staff, 'Please sign in again.', 401)
      check(!m.temporary, 'Change your temporary password first.', 403)
      const fresh = !!row.id
      if (!fresh && key) {
        const existing = await one(
          "select id,created,expires,body from content where author=$1 and request_id=$2 and room is not distinct from $3 and parent is not distinct from $4 and body=$5 and image is not distinct from $6 and quoted is not distinct from $7 and coalesce((select jsonb_agg(ap.image order by ap.slot) from album_photos ap where ap.item=content.id),'[]'::jsonb)=$8::jsonb and expires>now()",
          m.id,
          key,
          room,
          parent,
          body,
          image,
          quoted,
          extras,
        )
        if (existing) row = existing
      }
      check(
        !row.uploads || row.uploads <= 20,
        'Photo upload limit reached. Try again later.',
        429,
      )
      check(!row.hits || row.hits <= 35, 'Too many posts. Wait a minute.', 429)
      check(row.id, 'The original message expired or was removed.')
      if (fresh) await notify(m.id, { room, parent, body })
      return reply({
        id: row.id,
        author: m.id,
        display: m.display,
        batch: m.batch,
        portrait: m.portrait,
        admin: m.admin,
        created: row.created,
        expires: row.expires,
        body,
        photo: !!image,
        photoCount: images.length,
        mine: [],
        likes: 0,
        reposts: 0,
        replies: 0,
        quote: row.quote,
      })
    }
    if (a === 'pulse' || a === 'updates') {
      // Compare just the visible IDs and edit times. No unchanged message bodies in a poll.
      const visible = b.visible ?? []
      check(Array.isArray(visible) && visible.length <= 30)
      const target = a === 'pulse' ? number(b.room) : null
      const row = await one(
        `select array(select m.display from typing t join members m on m.id=t.member where m.active and not m.temporary and t.room=$1 and t.until_time>now() and m.id<>viewer.id and not exists(select 1 from content c where c.room=t.room and c.author=t.member and c.created>t.until_time-interval '6 seconds') limit 3) as typing,
      (select coalesce(json_object_agg(c.id,c.edited),'{}') from content c where c.id=any($4::int[]) and c.room is not distinct from $1 and c.parent is null and c.expires>now()) as visible,
      (select coalesce(json_agg(p),'[]') from (${timeline((target ? 'c.room=$1' : 'c.room is null and c.parent is null') + ' and c.id>$3 and c.expires>now()', 'viewer.id', true)}) p) as rows from (${sessionViewer('$2', '$5')}) viewer where not viewer.temporary`,
        target,
        token,
        b.after ? number(b.after) : 0,
        visible.map(number),
        staff,
      )
      check(row, 'Please sign in again.', 401)
      return reply(row)
    }

    // Authenticate and read in one database round trip. Only a fully signed-in
    // viewer can execute the private projection. Never return the session row.
    async function readPage(fields, args) {
      const row = await one(
        `select viewer.temporary, case when not viewer.temporary then json_build_object(${fields}) end as page
        from (${sessionViewer('$1', '$2')}) viewer`,
        ...args,
      )
      check(row, 'Please sign in again.', 401)
      check(!row.temporary, 'Change your temporary password first.', 403)
      return row.page
    }
    const arraySQL = (sql) =>
      `(select coalesce(json_agg(p),'[]') from (${sql}) p)`
    if (a === 'memberCard') {
      const id = str(b.id, 36)
      const page = await readPage(
        `'member', (select json_build_object(
        'id',m.id,'display',m.display,'bio',m.bio,'portrait',m.portrait,
        'phone',case when m.id=viewer.id or m.preferences->'showPhone'='true'::jsonb then nullif(m.phone,'') end,
        'dob',case when m.id=viewer.id or m.preferences->'showDob'='true'::jsonb then m.dob::text end)
        from members m where m.id=$3 and m.active and not m.temporary)`,
        [token, staff, id],
      )
      return reply(page)
    }
    if (a === 'people') {
      const sql = `select ${profileFields} from members m where active and not temporary and (display ilike $3 or batch ilike $3 or ${tagSQL} ilike $3) order by lower(display),id limit 100 offset $4`
      return reply(
        await readPage(`'people',${arraySQL(sql)}`, [
          token,
          staff,
          '%' + str(b.search || '', 80, true) + '%',
          b.offset ? number(b.offset) : 0,
        ]),
      )
    }
    if (a === 'photos' || a === 'portraits') {
      const faces = a === 'portraits'
      check(
        Array.isArray(b.ids) &&
          b.ids.length > 0 &&
          b.ids.length <= (faces ? 32 : 4),
      )
      if (faces)
        return reply(
          await readPage(
            `'photos',${arraySQL('select revision,photo from portraits where revision=any($3::uuid[])')}`,
            [token, staff, b.ids],
          ),
        )
      const ids = b.ids.map(number),
        slots = b.slots ?? ids.map(() => 0)
      check(
        Array.isArray(slots) &&
          slots.length === ids.length &&
          slots.every((i) => Number.isInteger(i) && i >= 0 && i < 8),
      )
      const sql = `select c.id, p.slot,case when p.slot=0 then c.image else ap.image end as image,c.expires
        from unnest($3::int[],$4::int[]) p(id,slot) join content c on c.id=p.id
        left join album_photos ap on ap.item=c.id and ap.slot=p.slot
        where c.image is not null and c.expires>now() and (p.slot=0 or ap.image is not null)`
      return reply(
        await readPage(`'photos',${arraySQL(sql)}`, [token, staff, ids, slots]),
      )
    }
    if (a === 'list') {
      let where = ['c.expires>now()'],
        args = [token, staff],
        add = (v) => '$' + args.push(v)
      if (b.room) where.push('c.room=' + add(number(b.room)))
      else if (b.parent) where.push('c.parent=' + add(number(b.parent)))
      else where.push('c.room is null and c.parent is null')
      if (b.id) where.push('c.id=' + add(number(b.id)))
      if (b.before) where.push('c.id<' + add(number(b.before)))
      if (b.after) where.push('c.id>' + add(number(b.after)))
      if (b.search) {
        const p = add('%' + str(b.search, 80) + '%')
        where.push('(c.body ilike ' + p + ' or m.display ilike ' + p + ')')
      }
      if (b.saved)
        where.push(
          "exists(select 1 from reactions r where r.item=c.id and r.member=viewer.id and r.kind='bookmark')",
        )
      if (b.author)
        where.push(
          '(c.author=' +
            add(str(b.author, 36)) +
            ' or exists(select 1 from reactions r where r.item=c.id and r.member=$' +
            args.length +
            " and r.kind='repost'))",
        )

      const feed = timeline(where.join(' and '), 'viewer.id', !!b.after)
      let fields = `'rows',${arraySQL(feed)}`
      if (b.thread && b.parent && !b.room) {
        const root = timeline(
          'c.id=$3 and c.parent is null and c.room is null and c.expires>now()',
          'viewer.id',
        )
        fields += `, 'original', (select row_to_json(p) from (${root}) p)`
      }
      const page = await readPage(fields, args)
      if (b.after) page.rows.reverse()
      return reply(page)
    }
    const m = await one(
      "select m.*,s.fresh>now()-interval '10 minutes' as recent from sessions s join members m on m.id=s.member and m.version=s.version where s.token=$1 and s.expires>now() and m.active and m.admin=$2 and (not m.temporary or m.valid_until>now())",
      token,
      staff,
    )
    if (!m) {
      setToken('', 0)
      if (a === 'me') return reply({ me: null })
    }
    check(m && m.admin === staff, 'Please sign in again.', 401)
    if (a === 'me') return reply({ me: pub(m) })
    if (a === 'password') {
      await limit('pw' + m.id, 8, 600)
      const next = password(b.next)
      check(next.trim().length >= 12, 'Use at least 12 characters.')
      if (!m.temporary)
        check(
          await matches(password(b.current), m.pw),
          'Current password is incorrect.',
        )
      check(!(await matches(next, m.pw)), 'Choose a different password.')
      // Commit the password change and its replacement session together.
      const newToken = rand()
      const updated = await one(
        `with updated as (
          update members set pw=$1,temporary=false,setup=null,valid_until=null,version=version+1
          where id=$2 and version=$3 and active and (not temporary or valid_until>now()) returning *
        ), issue as (
          insert into sessions(token,member,version) select $4,id,version from updated returning member
        )
        select updated.* from updated join issue on issue.member=updated.id`,
        await hash(next),
        m.id,
        m.version,
        digest(newToken),
      )
      check(updated, 'Please sign in again.', 401)
      setToken(newToken, 604800)
      await security(m.id, 'Password changed')
      return reply({ me: pub(updated) })
    }
    check(!m.temporary, 'Change your temporary password first.', 403)
    if (a === 'reauth') {
      await limit('pw' + m.id, 8, 600)
      check(
        await matches(password(b.password), m.pw),
        'Incorrect password.',
        403,
      )
      check(
        await one(
          'update sessions set fresh=now() where token=$1 and version=$2 and expires>now() returning member',
          token,
          m.version,
        ),
        'Please sign in again.',
        401,
      )
      return reply({})
    }
    const addKind = 'add:' + token
    if (a === 'keys')
      return reply({
        recent: m.recent,
        keys: await q(
          'select id,added from keys where member=$1 order by added',
          m.id,
        ),
      })
    if (['register', 'confirm', 'forget'].includes(a))
      check(m.recent, 'Confirm your password to manage passkeys.', 428)
    if (a === 'register') {
      await limit('add-key:' + m.id, 20, 600)
      const ids = await q('select id from keys where member=$1', m.id)
      check(ids.length < 10, 'Remove a passkey first.')
      return challenge(
        addKind,
        await generateRegistrationOptions({
          rpName: 'XCoAE',
          rpID,
          timeout: 90000,
          userID: new TextEncoder().encode(m.id),
          userName: m.email,
          userDisplayName: (staff ? 'Admin · ' : 'Alumni · ') + m.display,
          attestationType: 'none',
          excludeCredentials: ids,
          authenticatorSelection: {
            residentKey: 'required',
            userVerification: 'required',
          },
        }),
        m.id,
      )
    }
    if (a === 'confirm') {
      const expected = await consume(addKind, m.id)
      const result = await verifyRegistrationResponse({
        ...expected,
        response: b.response,
      }).catch(() => null)
      check(result?.verified, 'Could not verify this passkey.')
      const c = result.registrationInfo.credential
      check(
        await one(
          'insert into keys(id,member,pub,counter) select $1,id,$2,$3 from members where id=$4 and version=$5 and active and not temporary returning id',
          c.id,
          Buffer.from(c.publicKey).toString('base64url'),
          c.counter,
          m.id,
          m.version,
        ),
        'Please sign in again.',
        401,
      )
      await security(m.id, 'Passkey added')
      return reply({})
    }
    if (a === 'forget') {
      if (
        await one(
          'delete from keys where id=$1 and member=$2 returning id',
          str(b.id, 1500),
          m.id,
        )
      )
        await security(m.id, 'Passkey removed')
      return reply({})
    }
    if (a === 'tag') {
      const key = str(b.tag, 12)
      check(/^[a-f0-9]{12}$/.test(key))
      return reply({
        person: await one(
          'select ' +
            profileFields +
            ' from members m where active and not temporary and ' +
            tagSQL +
            '=$1',
          key,
        ),
      })
    }
    if (a === 'profile') {
      const address = b.email === undefined ? m.email : email(b.email)
      const phone = str(b.phone ?? m.phone ?? '', 24, true)
      check(
        !phone ||
          (/^\+?[\d ()-]{7,24}$/.test(phone) &&
            phone.replace(/\D/g, '').length >= 7),
        'Enter a valid phone number.',
      )
      const dob = b.dob === undefined ? pub(m).dob : str(b.dob, 10, true)
      check(
        (!dob && !m.dob) ||
          (/^\d{4}-\d\d-\d\d$/.test(dob) &&
            dob > '1900-01-01' &&
            Date.parse(dob) < Date.now() &&
            new Date(dob).toISOString().slice(0, 10) === dob),
        'Check your date of birth.',
      )
      if (address !== m.email) {
        await limit('pw' + m.id, 8, 600)
        check(
          await matches(password(b.current), m.pw),
          'Confirm your password to change email.',
          403,
        )
      }
      const updated = await one(
        `update members set display=$1,bio=$2,email=$3,dob=$4,phone=$5,preferences=preferences || $8::jsonb where id=$6 and active and version=$7 returning *,dob::text as dob_text`,
        str(b.display, 48),
        str(b.bio, 160, true),
        address,
        dob || null,
        phone,
        m.id,
        m.version,
        JSON.stringify(
          Object.fromEntries(
            ['showPhone', 'showDob']
              .filter((k) => typeof b[k] === 'boolean')
              .map((k) => [k, b[k]]),
          ),
        ),
      )
      check(updated, 'Please sign in again.', 401)
      if (address !== m.email) await security(m.id, 'Sign-in email changed')
      return reply({ me: pub({ ...updated, dob: updated.dob_text }) })
    }
    if (a === 'portrait') {
      const photo = b.photo === null ? null : mini(b.photo)
      const result = photo
        ? await one(
            `with up as (insert into portraits(member,revision,photo) values($1,gen_random_uuid(),$2)
      on conflict(member) do update set revision=excluded.revision,photo=excluded.photo returning revision)
      update members set portrait=up.revision from up where id=$1 returning portrait`,
            m.id,
            photo,
          )
        : await one(
            'with removed as (delete from portraits where member=$1) update members set portrait=null where id=$1 returning portrait',
            m.id,
          )
      return reply(result)
    }
    if (a === 'preferences') {
      const options = {}
      for (const k of categories) {
        check(typeof b[k] === 'boolean')
        options[k] = b[k]
      }
      await q(
        'update members set preferences=preferences || $1::jsonb where id=$2',
        JSON.stringify(options),
        m.id,
      )
      return reply({ preferences: options })
    }
    if (a === 'device') {
      const [key, active] = await Promise.all([
        identity(q, origin),
        one('select 1 from devices where session_token=$1', token),
      ])
      return reply({ key: key?.publicKey || null, enabled: !!active })
    }
    if (a === 'subscribe') {
      if (b.device === null) {
        await q('delete from devices where session_token=$1', token)
        return reply({})
      }
      check(
        validDevice(b.device) && !!(await identity(q, origin)),
        'This notification provider is unavailable.',
      )
      await limit('device' + m.id, 10, 600)
      await q(
        'insert into devices(endpoint,session_token,keys) values($1,$2,$3) on conflict(endpoint) do update set session_token=excluded.session_token,keys=excluded.keys',
        b.device.endpoint,
        token,
        JSON.stringify({
          auth: b.device.keys.auth,
          p256dh: b.device.keys.p256dh,
        }),
      )
      return reply({})
    }
    if (a === 'alerts') {
      const opts = prefs(m.preferences)
      const [events, birthdays] = await Promise.all([
        q(
          alertsSQL,
          m.id,
          '@' + handle(m.id) + '\\M',
          opts.mentions,
          opts.groups,
          opts.posts,
          opts.security,
        ),
        opts.birthdays ? q(birthdaysSQL, m.id) : [],
      ])
      return reply({ events, birthdays })
    }
    if (a === 'revise') {
      const body = str(b.body, 2000, true)
      const row = await one(
        `update content set body=$1,edited=now() where id=$2 and author=$3 and expires>now() and (room is null or length($1)<=1000) and (image is not null or $1<>'') returning id,body,edited`,
        body,
        number(b.id),
        m.id,
      )
      check(
        row,
        'Only your own active messages can be edited. Add text or keep a photo.',
        403,
      )
      return reply(row)
    }
    if (a === 'typing') {
      await limit('typing' + m.id, 45, 60)
      await q(
        "insert into typing(member,room,until_time) values($1,$2,now()+interval '6 seconds') on conflict(member) do update set room=$2,until_time=excluded.until_time",
        m.id,
        number(b.room),
      )
      return reply({})
    }
    if (a === 'group')
      return reply(
        (await one(
          'select id,name,logo from rooms where id=$1',
          number(b.room),
        )) || {},
      )
    if (a === 'info') return reply(await one(infoSQL))
    if (a === 'person')
      return reply({
        person: await one(
          'select ' +
            profileFields +
            ' from members m where active and not temporary and id=$1',
          b.id,
        ),
      })
    if (a === 'image') {
      const row = await one(
        'select image from content where id=$1 and expires>now()',
        number(b.id),
      )
      check(row?.image, 'Photo expired.', 404)
      return reply(row)
    }
    if (a === 'react') {
      const id = number(b.id),
        k = b.kind
      check(['like', 'bookmark', 'repost'].includes(k))
      check(typeof b.on === 'boolean')
      if (b.on)
        check(
          await one(
            "insert into reactions(item,member,kind) select id,$2,$3 from content where id=$1 and expires>now() and ($3='like' or (parent is null and room is null)) on conflict(item,member,kind) do update set kind=excluded.kind returning item",
            id,
            m.id,
            k,
          ),
          'This post has expired or was removed.',
          404,
        )
      else
        await q(
          'delete from reactions where item=$1 and member=$2 and kind=$3',
          id,
          m.id,
          k,
        )
      return reply({})
    }
    if (a === 'remove') {
      check(
        await one(
          'delete from content where id=$1 and (author=$2 or $3) returning id',
          number(b.id),
          m.id,
          m.admin,
        ),
        'Cannot delete this item.',
        403,
      )
      return reply({})
    }
    check(m.admin, 'Access denied.', 403)
    if (a === 'logo') {
      check(
        await one(
          'update rooms set logo=$1 where id=$2 returning id',
          b.photo === null ? null : mini(b.photo),
          number(b.room),
        ),
      )
      return reply({})
    }
    if (a === 'members')
      return reply({
        members: await q(
          'select id,email,legal_name,dob::text,batch,active,temporary,valid_until from members where not admin order by joined desc',
        ),
      })
    if (a === 'invite' || a === 'edit') {
      const name = str(b.name, 48),
        address = email(b.email),
        dob = str(b.dob, 10),
        batch = str(b.batch, 24, true)
      check(
        /^\d{4}-\d\d-\d\d$/.test(dob) &&
          Number.isFinite(Date.parse(dob)) &&
          new Date(dob).toISOString().slice(0, 10) === dob &&
          Date.parse(dob) < Date.now() &&
          dob > '1900-01-01',
        'Check the date of birth.',
      )
      if (a === 'edit') {
        check(
          await one(
            'update members set legal_name=$1,email=$2,dob=$3,batch=$4 where id=$5 and not admin returning id',
            name,
            address,
            dob,
            batch,
            b.id,
          ),
        )
        return reply({})
      }
      const temp = rand(15)
      await q(
        "insert into members(legal_name,email,dob,batch,pw,display) values($1,$2,$3,$4,$5,'Alumni '||substr(gen_random_uuid()::text,1,6))",
        name,
        address,
        dob,
        batch,
        await hash(temp),
      )
      return reply({ temp })
    }
    if (a === 'reset') {
      const temp = rand(15)
      check(
        await one(
          "with target as (update members set version=version+1,pw=$1,temporary=true,valid_until=now()+interval '7 days' where id=$2 and not admin returning id), revoked as (delete from keys where member in(select id from target)) select * from target",
          await hash(temp),
          b.id,
        ),
      )
      return reply({ temp })
    }
    if (a === 'active') {
      check(
        await one(
          'update members set active=$1,version=version+1 where id=$2 and not admin returning id',
          b.active === true,
          b.id,
        ),
      )
      return reply({})
    }
    if (a === 'destroy') {
      check(
        await one(
          'delete from members where id=$1 and not admin returning id',
          b.id,
        ),
      )
      return reply({})
    }
    if (a === 'policy') {
      check(Number.isInteger(b.hours) && b.hours >= 28 && b.hours <= 168)
      await q('update settings set hours=$1', b.hours)
      return reply({})
    }
    if (a === 'room') {
      await q('insert into rooms(name) values($1)', str(b.name, 36))
      return reply({})
    }
    check(false, 'Unknown action.', 404)
  } catch (e) {
    if (e.status === 503)
      return Response.json({ error: e.message }, { headers, status: 503 })
    if (connectionIssue(e))
      return Response.json({ error: unavailable }, { headers, status: 503 })
    if (e.status && e.status >= 400 && e.status < 500)
      return Response.json({ error: e.message }, { headers, status: e.status })
    if (['22P02', '23503', '22008'].includes(e.code))
      return Response.json(
        { error: 'Check your details or refresh the page.' },
        { headers, status: 400 },
      )
    const conflict = e.code === '23505'
    if (!conflict) console.error('Portal request failed', e.code || e.name)
    return Response.json(
      {
        error: conflict
          ? 'Already registered. Check the email, room or passkey.'
          : 'Could not complete the request. Please try again.',
      },
      { headers, status: conflict ? 409 : 500 },
    )
  }
}
