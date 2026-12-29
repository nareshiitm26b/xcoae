import { prefs, handle } from './activity.mjs'
export const publicKey = () =>
  (process.env.VAPID_PRIVATE_KEY &&
    process.env.VAPID_SUBJECT &&
    process.env.VAPID_PUBLIC_KEY) ||
  null
export function validDevice(sub) {
  try {
    const u = new URL(sub.endpoint)
    return (
      u.protocol === 'https:' &&
      !u.port &&
      !u.username &&
      !u.password &&
      sub.endpoint.length < 2000 &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[\w-]+\.)?push\.apple\.com|(?:[\w-]+\.)?notify\.windows\.com)$/.test(
        u.hostname,
      ) &&
      /^[\w-]{87}$/.test(sub.keys.p256dh) &&
      /^[\w-]{22}$/.test(sub.keys.auth)
    )
  } catch {
    return false
  }
}

// Preserve a configured host identity. Otherwise generate once in the private
// server database, scoped to this origin. Only the public half goes to clients.
export async function identity(q, origin) {
  if (publicKey())
    return {
      subject: process.env.VAPID_SUBJECT,
      publicKey: publicKey(),
      privateKey: process.env.VAPID_PRIVATE_KEY,
    }
  if (!origin || !origin.startsWith('https://')) return null
  const read =
    'select public_key as "publicKey",private_key as "privateKey" from push_identity where origin=$1'
  let [key] = await q(read, origin)
  if (!key) {
    const { generateVAPIDKeys } = await import('web-push')
    const pair = generateVAPIDKeys()
    await q(
      'insert into push_identity(origin,public_key,private_key) values($1,$2,$3) on conflict(origin) do nothing',
      origin,
      pair.publicKey,
      pair.privateKey,
    )
    ;[key] = await q(read, origin)
  }
  return { ...key, subject: origin }
}

async function sendBatch(q, origin, targets, category, send) {
  if (!targets.length) return
  const vapidDetails = await identity(q, origin)
  if (!vapidDetails) return
  send ??= (await import('web-push')).sendNotification
  for (let i = 0; i < targets.length; i += 12) {
    await Promise.all(
      targets.slice(i, i + 12).map(async (d) => {
        const kind = category(d)
        if (!prefs(d.preferences)[kind] || !validDevice(d)) return
        try {
          await send(
            { endpoint: d.endpoint, keys: d.keys },
            JSON.stringify({ kind, staff: d.admin }),
            {
              TTL: kind === 'birthdays' ? 21600 : 600,
              timeout: 4000,
              vapidDetails,
            },
          )
        } catch (err) {
          if ([404, 410].includes(err.statusCode))
            await q('delete from devices where endpoint=$1', d.endpoint)
          else
            console.warn(
              'Notification provider unavailable',
              Number(err.statusCode) || 0,
            )
        }
      }),
    )
  }
}
export async function deliver(
  q,
  who,
  { body = '', room, parent, security = false } = {},
  origin,
  send,
) {
  const mentions = new Set(
    Array.from(body.matchAll(/@([\da-f]{12})\b/gi), (x) => x[1].toLowerCase()),
  )
  const targets = await q(
    `select d.endpoint,d.keys,m.preferences,m.id,m.admin from devices d join sessions s on s.token=d.session_token join members m on m.id=s.member
    where s.expires>now() and m.version=s.version and m.active and not m.temporary and
    (case when $2::boolean then m.id=$1 else m.id<>$1 and ($3::int is null or m.id=(select author from content where id=$3) or left(replace(m.id::text,'-',''),12)=any($4::text[])) end)`,
    who,
    security,
    parent || null,
    [...mentions],
  )
  await sendBatch(
    q,
    origin,
    targets,
    (d) =>
      security
        ? 'security'
        : mentions.has(handle(d.id))
          ? 'mentions'
          : room
            ? 'groups'
            : 'posts',
    send,
  )
}

// Claim the day's reminder atomically. No names, dates or message bodies in push payloads.
export async function birthdayPush(q, origin, send) {
  const targets =
    await q(`with today as (select (now() at time zone 'Asia/Kolkata')::date as day)
  update devices d set birthday_sent=t.day from sessions s join members m on m.id=s.member cross join today t
  where s.token=d.session_token and s.expires>now() and s.version=m.version and m.active and not m.temporary
    and d.birthday_sent is distinct from t.day and coalesce(m.preferences->>'birthdays','true')='true'
    and exists(select 1 from members b where b.active and not b.temporary and b.id<>m.id and b.preferences->>'shareBirthday'='true'
      and to_char(b.dob,'MMDD')=to_char(t.day,'MMDD'))
  returning d.endpoint,d.keys,m.preferences,m.admin`)
  await sendBatch(q, origin, targets, () => 'birthdays', send)
}
