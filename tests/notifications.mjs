// Exercise the Android invitation and device toggles using simulated browser APIs.
// This does not contact a push provider or prove delivery on a physical device.
import { fixture } from './local.mjs'
import { chromium } from 'playwright-core'
import { rand, digest } from '../lib/security.mjs'
import { generateVAPIDKeys } from 'web-push'
import assert from 'node:assert/strict'
const pair = generateVAPIDKeys()
process.env.VAPID_PRIVATE_KEY = pair.privateKey
process.env.VAPID_PUBLIC_KEY = pair.publicKey
process.env.VAPID_SUBJECT = 'mailto:qa@example.invalid'
const f = await fixture()
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--disable-gpu'],
})
try {
  await f.db.exec(
    "update members set temporary=false;insert into members(email,legal_name,display,pw,temporary) values('qa@example.invalid','Example','Example','local',false)",
  )
  for (const staff of [false, true]) {
    const tok = rand(),
      p = await browser.newPage({
        userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile',
        viewport: { width: 360, height: 740 },
      })
    p.setDefaultTimeout(15000)
    await f.db.query(
      'insert into sessions(token,member,version) select $1,id,version from members where admin=$2',
      [digest(tok), staff],
    )
    await p
      .context()
      .addCookies([
        {
          name: staff ? '__Host-coae-staff' : '__Host-coae',
          url: 'https://localhost/',
          secure: true,
          value: tok,
        },
      ])
    await p.addInitScript(
      ({ keys }) => {
        window.calls = 0
        Object.defineProperty(window, 'Notification', {
          value: {
            permission: 'default',
            requestPermission: async () => {
              window.calls++
              Notification.permission = 'granted'
              return 'granted'
            },
          },
        })
        Object.defineProperty(window, 'PushManager', { value: class {} })
        const manager = {
          getSubscription: async () => null,
          subscribe: async () => ({
            toJSON: () => ({
              endpoint: 'https://fcm.googleapis.com/fcm/send/example',
              keys,
            }),
          }),
        }
        Object.defineProperty(navigator, 'serviceWorker', {
          value: {
            register: async () => {},
            addEventListener() {},
            ready: Promise.resolve({ pushManager: manager }),
          },
        })
      },
      { keys: { auth: rand(16), p256dh: rand(65) } },
    )
    await p.goto(f.origin + (staff ? '/admin/' : '/'))
    await p.waitForSelector('dialog [data-act=allowAlerts]')
    assert.equal(await p.evaluate(() => window.calls), 0)
    await p.click('dialog [data-act=allowAlerts]')
    await p.waitForSelector('dialog [data-act=disablePush]')
    assert.equal(await p.evaluate(() => window.calls), 1)
    assert.equal(
      (await f.client.query('select count(*)::int as n from devices'))[0].n,
      1,
    )
    await p.click('dialog [data-act=disablePush]')
    await p.waitForSelector('dialog [data-act=enablePush]')
    assert.equal(
      (await f.client.query('select count(*)::int as n from devices'))[0].n,
      0,
    )
    await p.close()
    console.log(
      staff ? 'Admin' : 'Alumni',
      'simulated Android permission, opt-in and opt-out passed',
    )
  }
} finally {
  await browser.close()
  await f.close()
}
