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
  await nav('profile')
  await act('editProfile')
  await fill('bio', 'Staff test bio')
  await submit('editProfile')
  await wait('.profile p:has-text("Staff test bio")')
  await nav('manage')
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
  await page.setInputFiles('#file', Array(6).fill('public/icon-512.png'))
  await wait('#preview .draftTile:nth-child(6)')
  await click('[data-act=clear]')
  assert.equal(await page.locator('.draftTile').count(), 5)
  await fill('body', 'Group photos')
  await submit('composer')
  await wait('.album .remaining:has-text("+1")')
  await wait('.album .picture:nth-child(4):not(.waiting)')
  await shot('album')
  await page.setViewportSize({ width: 320, height: 690 })
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    'album overflow',
  )
  await page.setViewportSize({ width: 375, height: 812 })
  await click('.album .remaining')
  await wait('dialog h2:has-text("4 of 5")')
  await click('dialog [aria-label="Next photo"]')
  await wait('dialog h2:has-text("5 of 5")')
  await click('dialog [aria-label="Previous photo"]')
  await wait('dialog h2:has-text("4 of 5")')
  await act('close')
  await click('[data-act=remove]')
  await page.waitForSelector('.album', { state: 'detached' })
  console.log(
    'Multi-photo compose, removal, grid, gallery navigation and deletion passed',
  )
  await page.setInputFiles('#file', 'public/icon-512.png')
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
  // Exercise profile privacy, directory, notification settings, edits and chat as two sessions.
  await nav('profile')
  await act('editProfile')
  await fill('bio', 'Alumni bio only')
  await submit('editProfile')
  await wait('.profile p:has-text("Alumni bio only")')
  await act('portrait')
  await page.setInputFiles('dialog input[type=file]', 'public/icon-192.png')
  await wait('#miniPreview:not([hidden])')
  await submit('portrait')
  await wait('.profile img.ready')
  await act('editProfile')
  await fill('phone', '1234567890')
  await page.check('[name=showPhone]')
  await page.check('[name=showDob]')
  await fill('bio', 'Alumni association')
  await fill('dob', '2001-03-10')
  await fill('email', 'new@example.test')
  await fill('current', password)
  await submit('editProfile')
  await wait('.profile p:has-text("Alumni association")')
  await shot('profile')
  await act('menu')
  await click('dialog [data-act=notifications]')
  await wait('#preferences')
  await page.locator('[name=shareBirthday]').check()
  await submit('preferences')
  await page.waitForSelector('dialog', { state: 'hidden' })
  await click('.top [data-view=directory]')
  await wait('.member')
  await shot('directory')
  await fill('filter', 'XCoAE')
  await submit('directory')
  await wait('#directoryList .member:only-child')
  const directoryStart = f.calls.length
  await click('.member')
  await wait('.profile h2:has-text("XCoAE")')
  await wait('.memberCard dd:has-text("Not shared")')
  assert.equal(
    await page.locator('.profile details,#items,#composer,article').count(),
    0,
  )
  assert.equal(f.calls.slice(directoryStart).includes('list'), false)
  await click('.top [aria-label=Back]')
  await wait('#directoryList .member:only-child')
  assert.equal(await page.inputValue('[name=filter]'), 'XCoAE')
  await fill('filter', 'Sample Graduate')
  await submit('directory')
  await click('.member:has-text("Sample Graduate")')
  await wait('.memberCard dd:has-text("1234567890")')
  await wait('.memberCard dd:has-text("2001")')
  await shot('member-card')
  await click('.portraitOpen')
  await wait('.fullPortrait')
  await shot('portrait-view')
  await act('close')
  assert.equal(await page.locator('#items,#composer,article').count(), 0)
  await nav('profile')
  await wait('#items article')
  await nav('home')
  await wait('#items article')
  // Hold list requests entirely. Cached tabs and the tapped post must render
  // before any response arrives. A late tab response must not replace the thread.
  let release
  const gate = new Promise((r) => {
    release = r
  })
  await page.route('**/functions/api', async (route) => {
    if (route.request().postDataJSON().action === 'list') await gate
    await route.continue()
  })
  try {
    for (const target of ['profile', 'home']) {
      await nav(target)
      await page.waitForSelector(
        '[data-view="' + target + '"].stream #items article',
        { timeout: 1500 },
      )
    }
    await act('thread')
    await page.waitForSelector('#original article', { timeout: 1500 })
    assert.equal(await page.locator('#original .pending').count(), 0)
  } finally {
    release()
  }
  await wait('#items article')
  await page.unroute('**/functions/api')
  console.log(
    'Directory-only profiles, shared contact details and instant tab and thread rendering passed',
  )
  await nav('home')
  await wait('article')
  await act('revise')
  await fill('message', 'Updated memory')
  await submit('revise')
  await wait('article .body:has-text("Updated memory")')
  await act('thread')
  await wait('#items article')
  await act('quote')
  await fill('body', 'Follow-up reply')
  await submit('composer')
  await wait('#items article blockquote')
  await shot('thread')
  await nav('chat')
  await wait('.bubble')
  await act('quote')
  await fill('body', 'Thanks @X')
  await wait('#suggest button')
  await click('#suggest button')
  await submit('composer')
  await wait('article .tag')
  await shot('atti')
  await page.setViewportSize({ width: 320, height: 670 })
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    'Chat overflow',
  )
  await page.setViewportSize({ width: 375, height: 812 })
  page = admin
  await click('.top [data-view=alerts]')
  await wait('.event:has-text("mentioned you")')
  await click('.event:has-text("mentioned you")')
  await wait('article .tag')
  await click('.chatHead [data-act=group]')
  await act('logo')
  await page.setInputFiles('dialog input[type=file]', 'public/icon-192.png')
  await wait('#miniPreview:not([hidden])')
  await submit('logo')
  await wait('.groupLogo img')
  await fill('body', 'Atti group news')
  await submit('composer')
  await alumni.waitForSelector('.body:has-text("Atti group news")')
  await click('.outgoing [data-act=revise]')
  await fill('message', 'Edited group message')
  await submit('revise')
  await alumni.waitForSelector('.body:has-text("Edited group message")')
  await click('.outgoing [data-act=remove]')
  await alumni.waitForSelector('.body:has-text("Edited group message")', {
    state: 'detached',
  })
  page = alumni
  await nav('home')
  await wait('article')
  // Simulate a lost response after a real commit, then retry the identical send.
  await page.route('**/functions/api', async (route) => {
    if (route.request().postDataJSON().action === 'write') {
      await route.fetch()
      await route.abort()
      return
    }
    await route.continue()
  })
  await fill('body', 'Retry check')
  await submit('composer')
  await wait('#composer [type=submit]:enabled')
  assert.equal(
    await page.locator('#composer textarea').inputValue(),
    'Retry check',
  )
  assert.equal(await page.locator('.body:has-text("Retry check")').count(), 0)
  await page.unroute('**/functions/api')
  await submit('composer')
  await wait('.body:has-text("Retry check")')
  assert.equal(
    (await f.client.query("select id from content where body='Retry check'"))
      .length,
    1,
  )
  await click('[data-act=remove]')
  await page.waitForSelector('.body:has-text("Retry check")', {
    state: 'detached',
  })
  await page.route('**/functions/api', async (route) => {
    if (route.request().postDataJSON().action === 'list') return route.abort()
    await route.continue()
  })
  await nav('saved')
  await wait('#items .empty:has-text("Could not load")')
  await page.unroute('**/functions/api')
  await click('#items [data-act=reload]')
  await wait('article')
  await nav('home')
  await wait('article')
  console.log(
    'Directory, photo, contact details, settings, quoted replies, mentions, group logo, receiving and failed-request recovery passed',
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
  if (page) await shot('error')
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
