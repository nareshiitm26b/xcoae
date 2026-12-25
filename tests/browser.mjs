import { fixture } from './local.mjs'
import { chromium } from 'playwright-core'
import { rand } from '../lib/security.mjs'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--disable-gpu'],
})
let f, page
const errors = []
async function portal(admin) {
  const p = await browser.newPage({
    viewport: admin
      ? { width: 1366, height: 850 }
      : { width: 375, height: 812 },
  })
  p.setDefaultTimeout(30000)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log('pageerror', e.message)
  })
  p.on('dialog', (d) => d.accept())
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
  await p.goto(f.origin + (admin ? '/admin/' : '/'))
  await p.waitForSelector('#login')
  assert.equal(await p.locator('input[name=code]').count(), 0)
  return p
}
const shot = async (name) => {
  if (process.env.QA_SHOTS) {
    await page.waitForTimeout(550)
    await page.screenshot({
      path: process.env.QA_SHOTS + '/' + name + '.png',
      fullPage: true,
    })
  }
}
const fill = (name, val) => page.locator('[name="' + name + '"]').fill(val)
const click = (selector) => page.locator(selector).first().click()
const act = (name) => click('[data-act="' + name + '"]')
const nav = (name) => click('nav [data-view="' + name + '"]')
const submit = (id) => click('#' + id + ' [type=submit]')
const wait = (s) => page.waitForSelector(s)
async function signin(email, temp, admin) {
  await fill('email', email)
  await fill('password', temp)
  await act('eye')
  assert.equal(
    await page.locator('[name=password]').getAttribute('type'),
    'text',
  )
  await act('eye')
  await submit('login')
  await wait('#password')
  const password = rand(18)
  await fill('next', password)
  await fill('confirm', password)
  await submit('password')
  if (!admin) {
    await fill('display', 'Sample Graduate')
    await submit('publicName')
  }
  await wait('[data-act=addKey]')
  await act('addKey')
  await wait(admin ? '#students' : '#composer')
  console.log(
    admin ? 'Admin' : 'Alumni',
    'password change and passkey registration passed',
  )
  if (!admin) await act('menu')
  await click(admin ? '.rail [data-act=logout]' : 'dialog [data-act=logout]')
  await wait('#login')
  await act('passkey')
  await wait(admin ? '#students' : '#composer')
  console.log(admin ? 'Admin' : 'Alumni', 'passkey sign-in passed')
  return password
}
try {
  f = await fixture()
  console.log('Database ready')
  const admin = (page = await portal(true))
  await shot('admin')
  await signin(f.email, f.password, true)
  await act('invite')
  const alumniEmail = 'alumni@example.test'
  await fill('name', 'Test Student')
  await fill('email', alumniEmail)
  await fill('dob', '2000-02-15')
  await fill('batch', '2018')
  await submit('invite')
  await wait('#credentials')
  const temp = (await page.locator('#credentials').innerText()).split(
    'Password: ',
  )[1]
  await act('close')
  await wait('.student')
  await shot('manage')
  await act('student')
  await act('edit')
  await fill('batch', '2020')
  await submit('edit')
  await page.waitForSelector('dialog', { state: 'hidden' })
  await wait('.student')
  assert.equal(
    (await f.client.query('select batch from members where not admin'))[0]
      .batch,
    '2020',
  )
  await act('policy')
  await fill('hours', '72')
  await submit('policy')
  await wait('[data-act=policy]:has-text("72h")')
  await act('newRoom')
  await fill('name', 'Class reunion')
  await submit('room')
  await wait('.channel:has-text("Class reunion")')
  console.log(
    'Admin member editing, content expiry settings and group creation passed',
  )
  const alumni = (page = await portal(false))
  await shot('mobile')
  const password = await signin(alumniEmail, temp, false)
  await page.setInputFiles('#file', 'public/campus.webp')
  await wait('#preview img')
  await fill('body', 'Campus weekend')
  await submit('composer')
  await wait('.picture:not(.waiting) img[src]')
  assert.equal(f.calls.filter((x) => x === 'photos').length, 0)
  await shot('feed')
  await act('like')
  await wait('.like.on')
  await act('bookmark')
  await wait('.bookmark.on')
  await act('repost')
  await wait('.repost.on')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    act('download'),
  ])
  assert.match(download.suggestedFilename(), /^XCoAE-.*\.webp$/)
  await act('zoom')
  await wait('.full')
  await act('close')
  await nav('saved')
  await wait('.picture:not(.waiting) img[src]')
  await act('thread')
  await fill('body', 'A reply')
  await submit('composer')
  await wait('#items article')
  await nav('chat')
  await fill('body', 'Hello')
  await submit('composer')
  await wait('#items article')
  await nav('explore')
  await fill('query', 'Campus')
  await submit('search')
  await wait('#items article')
  await nav('home')
  await wait('.picture:not(.waiting) img[src]')
  assert.equal(f.calls.filter((x) => x === 'photos').length, 0)
  await page.reload()
  await wait('.picture:not(.waiting) img[src]')
  assert.equal(f.calls.filter((x) => x === 'photos').length, 1)
  await act('reload')
  await page.waitForTimeout(450)
  assert.equal(f.calls.filter((x) => x === 'photos').length, 1)
  console.log(
    'Photo upload, reuse, zoom, likes, bookmarks, replies, chat, search passed',
  )
  await f.db.exec("update sessions set fresh=now()-interval '20 minutes'")
  await nav('profile')
  await act('security')
  await act('addKey')
  await wait('#reauth')
  await fill('password', password)
  await submit('reauth')
  await wait('dialog [data-act=forget]')
  await act('forget')
  await page.waitForSelector('dialog [data-act=forget]', { state: 'detached' })
  await act('close')
  await act('menu')
  await click('dialog [data-act=theme]')
  await wait('body.dark')
  await nav('home')
  await wait('article')
  for (const width of [320, 375, 768, 1366]) {
    await page.setViewportSize({ width, height: 830 })
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      'overflow at ' + width,
    )
  }
  console.log(
    'Reauthentication, key removal, dark mode, responsive sizing passed',
  )
  page = admin
  await nav('home')
  await wait('.picture:not(.waiting) img[src]')
  await act('remove')
  await wait('.empty')
  await nav('manage')
  await act('student')
  await act('reset')
  await wait('#credentials')
  await act('close')
  await alumni.reload()
  await alumni.waitForSelector('#login')
  console.log('Moderation, account reset and session revocation passed')
  assert.deepEqual(errors, [])
} catch (e) {
  console.error('Last calls:', f?.calls.slice(-10))
  if (page)
    console.error(
      'UI:',
      await page
        .locator('h1,h2,.error,#toast')
        .allTextContents()
        .catch(() => []),
    )
  throw e
} finally {
  await browser.close()
  await f?.close()
}
