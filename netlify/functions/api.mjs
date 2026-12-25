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
  const value = process.env.PORTAL_ORIGIN || process.env.URL || ctx.site?.url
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
})
export default async function api(req, ctx) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  }
  const reply = (data) => Response.json(data, { headers })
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
    check(raw.length < 505000, 'Choose a smaller photo.')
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
    if (a === 'me' && !rawToken) return reply({ me: null })
    check(ctx.db || process.env.DATABASE_URL, unavailable, 503)
    const db = ctx.db || neon(process.env.DATABASE_URL)
    const q = (s, ...v) => run(db, s, v),
      one = async (...args) => (await q(...args))[0]
    const token = digest(rawToken || '')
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
      await q(
        "insert into sessions(token,member,version,expires) values($1,$2,$3,case when $4::boolean then now()+interval '15 minutes' else now()+interval '7 days' end)",
        digest(value),
        m.id,
        m.version,
        m.temporary,
      )
      setToken(value, m.temporary ? 900 : 604800)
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
    if (['login', 'authStart', 'authEnd'].includes(a))
      await limit('auth:' + ctx.ip, 90, 600)
    if (a === 'login') {
      const id = email(b.email),
        pw = password(b.password)
      await limit('login:' + ctx.ip + ':' + id, 10, 600)
      const m = await one(
        'select * from members where email=$1 and active and admin=$2 and (not temporary or valid_until>now())',
        id,
        b.staff === true,
      )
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
      return reply({})
    }
    if (a === 'forget') {
      await q(
        'delete from keys where id=$1 and member=$2',
        str(b.id, 1500),
        m.id,
      )
      return reply({})
    }
    if (a === 'profile') {
      const updated = await one(
        'update members set display=$1,bio=$2 where id=$3 returning *',
        str(b.display, 48),
        str(b.bio, 160, true),
        m.id,
      )
      return reply({ me: pub(updated) })
    }
    if (a === 'info')
      return reply(
        await one(
          'select hours,(select count(*)::int from members where active and not admin) as total,(select json_agg(rooms order by id) from rooms) as rooms from settings',
        ),
      )
    if (a === 'person')
      return reply({
        person: await one(
          'select id,display,bio,batch,admin from members where active and not temporary and id=$1',
          b.id,
        ),
      })
    if (a === 'people')
      return reply({
        people: await q(
          'select id,display,bio,batch,admin from members where active and not temporary and (display ilike $1 or batch ilike $1) order by display limit 100',
          '%' + str(b.search || '', 80, true) + '%',
        ),
      })
    if (a === 'photos') {
      check(Array.isArray(b.ids) && b.ids.length > 0 && b.ids.length <= 4)
      const ids = [...new Set(b.ids.map(number))]
      return reply({
        photos: await q(
          'select id,image,expires from content where id=any($1::int[]) and image is not null and expires>now()',
          ids,
        ),
      })
    }
    if (a === 'image') {
      const row = await one(
        'select image from content where id=$1 and expires>now()',
        number(b.id),
      )
      check(row?.image, 'Photo expired.', 404)
      return reply(row)
    }
    if (a === 'list') {
      let where = ['c.expires>now()'],
        args = [m.id],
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
          "exists(select 1 from reactions r where r.item=c.id and r.member=$1 and r.kind='bookmark')",
        )
      if (b.author)
        where.push(
          '(c.author=' +
            add(str(b.author, 36)) +
            ' or exists(select 1 from reactions r where r.item=c.id and r.member=$' +
            args.length +
            " and r.kind='repost'))",
        )
      const rows = await q(
        "select c.id,c.author,c.created,c.expires,c.body,c.image is not null as photo,m.display,m.batch,m.admin,(select count(*)::int from content t where t.parent=c.id and t.expires>now()) as replies,(select count(*)::int from reactions r where item=c.id and kind='like') as likes,(select count(*)::int from reactions r where item=c.id and kind='repost') as reposts,array(select kind from reactions where item=c.id and member=$1) as mine from content c join members m on c.author=m.id where " +
          where.join(' and ') +
          ' order by c.id desc limit 30',
        ...args,
      )
      return reply({ rows })
    }
    if (a === 'write') {
      check(!(b.room && b.parent))
      await limit('post' + m.id, 35, 60)
      const body = str(b.body, b.room ? 1000 : 2000, true),
        image = b.image || null
      if (image) {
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
        await limit('images' + m.id, 20, 3600)
      }
      check(image || body, 'Write a message or attach a photo.')
      const row = await one(
        "insert into content(author,body,image,room,parent,expires) select $1,$2,$3,$4,$5,least(now()+hours*interval '1 hour',p.expires) from settings left join content p on p.id=$5 where $5::int is null or (p.room is null and p.parent is null and p.expires>now()) returning id,expires",
        m.id,
        body,
        image,
        b.room ? number(b.room) : null,
        b.parent ? number(b.parent) : null,
      )
      check(row, 'This post is no longer available.')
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
