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
// Do not send message text, contact information or member identifiers to lock screens.
export async function deliver(
  q,
  who,
  { body = '', room, parent, security = false } = {},
) {
  if (!publicKey()) return
  const { sendNotification } = await import('web-push')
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
  for (let i = 0; i < targets.length; i += 12)
    await Promise.all(
      targets.slice(i, i + 12).map(async (d) => {
        const kind = security
          ? 'security'
          : mentions.has(handle(d.id))
            ? 'mentions'
            : room
              ? 'groups'
              : 'posts'
        if (!prefs(d.preferences)[kind] || !validDevice(d)) return
        try {
          await sendNotification(
            { endpoint: d.endpoint, keys: d.keys },
            JSON.stringify({ kind, staff: d.admin }),
            {
              TTL: 600,
              timeout: 4500,
              vapidDetails: {
                subject: process.env.VAPID_SUBJECT,
                publicKey: publicKey(),
                privateKey: process.env.VAPID_PRIVATE_KEY,
              },
            },
          )
        } catch (err) {
          if ([404, 410].includes(err.statusCode))
            await q('delete from devices where endpoint=$1', d.endpoint)
        }
      }),
    )
}
