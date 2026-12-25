import { passkeys } from './lib/passkeys.js'
import { photoStore, compressPhoto } from './lib/photos.js'
import {
  createElement,
  House,
  Search,
  Bell,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  UserRound,
  MessageCircle,
  MessageCircleMore,
  Heart,
  Repeat2,
  Bookmark,
  Share,
  Download,
  Image,
  Send,
  Plus,
  X,
  ArrowLeft,
  ArrowRight,
  UsersRound,
  LogOut,
  KeyRound,
  Trash2,
  RefreshCw,
  Settings2,
  ShieldCheck,
  PenLine,
  Check,
  Copy,
  GraduationCap,
  Sun,
  Moon,
  Menu,
  Ellipsis,
  Clock3,
  Info,
  MapPin,
  Smartphone,
  BadgeCheck,
  Fingerprint,
  ChevronRight,
  Hash,
} from 'lucide'
const icons = {
  House,
  Search,
  Bell,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  UserRound,
  MessageCircle,
  MessageCircleMore,
  Heart,
  Repeat2,
  Bookmark,
  Share,
  Download,
  Image,
  Send,
  Plus,
  X,
  ArrowLeft,
  ArrowRight,
  UsersRound,
  LogOut,
  KeyRound,
  Trash2,
  RefreshCw,
  Settings2,
  ShieldCheck,
  PenLine,
  Check,
  Copy,
  GraduationCap,
  Sun,
  Moon,
  Menu,
  Ellipsis,
  Clock3,
  Info,
  MapPin,
  Smartphone,
  BadgeCheck,
  Fingerprint,
  ChevronRight,
  Hash,
}
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)],
  root = $('#root'),
  dialog = $('dialog'),
  staff = document.body.hasAttribute('data-staff')
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  )
const svgCache = new Map()
function ic(i, n = 21) {
  const key = i + ':' + n
  if (!svgCache.has(key)) {
    const [tag, attrs, children] = icons[i]
    svgCache.set(
      key,
      createElement([
        tag,
        {
          ...attrs,
          width: n,
          height: n,
          'stroke-width': 1.85,
          'aria-hidden': true,
        },
        children,
      ]).outerHTML,
    )
  }
  return svgCache.get(key)
}
const btn = (act, icon, label, cl = '', attrs = '') =>
  `<button type="button" class="${cl}" data-act="${act}" ${attrs}>${icon ? ic(icon) : ''}${label ? '<span>' + label + '</span>' : ''}</button>`
const ib = (act, icon, label, cl = '', attrs = '') =>
  btn(
    act,
    icon,
    '',
    'round ' + cl,
    `aria-label="${label}" title="${label}" ${attrs}`,
  )
const keys = passkeys(api)
const pictures = photoStore(api)
const brand = `<div class="brand"><img src="/icon-192.png" alt="">XCoAE</div>`
const field = (
  label,
  name,
  type = 'text',
  value = '',
  extra = 'required',
  icon = '',
  placeholder = '',
) =>
  `<label>${label}<span class="input">${icon ? ic(icon, 19) : ''}<input name="${name}" type="${type}" value="${esc(value)}" placeholder="${placeholder}" ${extra}>${type === 'password' ? ib('eye', 'Eye', 'Show password') : ''}</span></label>`
const pass = (label = 'Password', name = 'password', fresh = false) =>
  field(
    label,
    name,
    'password',
    '',
    fresh
      ? 'required autocomplete="new-password" minlength="12" maxlength="160"'
      : 'required autocomplete="current-password" maxlength="160"',
    'LockKeyhole',
    fresh ? 'At least 12 characters' : 'Enter your password',
  )
const submit = (t, i = '') =>
  `<button class="primary wide" type="submit">${t}${i ? ic(i, 19) : ''}</button>`
let me,
  info,
  installEvent,
  timer,
  view,
  room = 1,
  rows = [],
  members = [],
  people = [],
  generation = 0,
  attached = null,
  focusPost,
  search = '',
  selected,
  stamp,
  toastTimer
const toast = (t) => {
  clearTimeout(toastTimer)
  $('#toast').textContent = t
  $('#toast').classList.add('show')
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 3700)
}
const pop = (title, body) => {
  dialog.innerHTML = `<header><h2>${title}</h2>${ib('close', 'X', 'Close')}</header>${body}`
  dialog.showModal()
}
function close() {
  dialog.close()
  dialog.innerHTML = ''
}
dialog.onclose = () => {
  if (!dialog.open) dialog.innerHTML = ''
}
async function api(action, args = {}) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 25000)
  let res
  try {
    res = await fetch('/.netlify/functions/api', {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...args, action, staff }),
    })
  } catch {
    throw Error(
      'Could not reach the portal. Check your connection and try again.',
    )
  } finally {
    clearTimeout(timeout)
  }
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw Error('The portal service is unavailable. Please try again shortly.')
  const data = await res
    .json()
    .catch(() => ({ error: 'Connection interrupted. Please retry.' }))
  if (res.status === 401 && me) login()
  if (data.error || !res.ok)
    throw Object.assign(Error(data.error || 'Please try again.'), {
      status: res.status,
    })
  return data
}
function login() {
  keys.clear()
  pictures.clear()
  observer.disconnect()
  clearTimeout(toastTimer)
  $('#toast').classList.remove('show')
  clearInterval(timer)
  generation++
  me = null
  view = null
  search = ''
  focusPost = null
  room = 1
  rows = []
  members = []
  people = []
  attached = null
  info = null
  selected = null
  close()
  document.body.classList.remove('dark')
  root.innerHTML = `<div class="auth"><section class="scene"><div class="location">${ic('MapPin', 16)} Chennai, India</div><div class="caption"><h1>Once classmates.<br>Always connected.</h1><p>Centre of Academic Excellence · Saidapet</p></div></section>
 <section class="entry"><header>${brand}${staff ? ic('ShieldCheck', 28) : btn('install', 'Download', 'Install app', 'outline small install')}</header>
 <div class="signin"><div class="eyebrow">${ic(staff ? 'ShieldCheck' : 'GraduationCap', 20)} ${staff ? 'Administration' : 'Alumni portal'}</div>
 <h1>${staff ? 'Admin sign in' : 'Welcome back'}</h1>
 <p>${staff ? 'First time? Use your email and temporary password.' : 'Sign in to your alumni network.'}</p>
 <form id="login">${field('Email address', 'email', 'email', '', 'required autocomplete="username" inputmode="email" autocapitalize="none" maxlength="254"', 'Mail', 'you@example.com')}
 ${pass()}
 <div id="signError" class="error" role="alert" hidden></div>${submit('Sign in', 'ArrowRight')}</form>
 <div class="or">or</div>${btn('passkey', 'Fingerprint', 'Sign in with passkey', 'outline wide')}
 <div class="help">Need help signing in? ${btn('help', '', 'Get help', 'link')}</div></div>
 <footer>${ic('LockKeyhole', 15)} Private network · ${staff ? 'Staff' : 'Invited alumni'} only · v1.1</footer></section></div>`
  if (!keys.supported()) {
    $('.or').hidden = true
    $('[data-act="passkey"]').hidden = true
  }
  if (matchMedia('(display-mode: standalone)').matches) $('.install')?.remove()
}
function setup(mode) {
  root.innerHTML = `<div class="setup">${brand}<div class="eyebrow">${ic(mode === 'key' ? 'Fingerprint' : 'ShieldCheck')} Account setup</div><h1>${mode === 'password' ? 'Set your password' : mode === 'name' ? 'Choose a display name' : 'Add a passkey'}</h1>
 ${mode === 'password' ? `<p>Replace your temporary password to continue.</p><form id="password">${pass('New password', 'next', true)}${pass('Confirm password', 'confirm', true)}${submit('Continue')}</form>` : mode === 'name' ? `<p>Alumni will see this name. Your email and date of birth stay private.</p><form id="publicName">${field('Display name', 'display', 'text', '', 'required maxlength="48"')}${submit('Continue')}</form>` : `<p>Use your fingerprint, face or screen lock to sign in to ${esc(location.hostname)}. Your password will still work.</p>${btn('addKey', 'Fingerprint', 'Create passkey', 'primary wide')}${btn('skip', '', 'Maybe later', 'wide')}`}<div id="signError" role="alert" class="error" hidden></div>${btn('logout', 'LogOut', 'Sign out', 'link')}</div>`
  if (mode === 'key') {
    if (keys.supported()) keys.prepare()
    else {
      $('.setup p').textContent =
        'Passkeys are unavailable in this browser. Continue with your password.'
      $('.setup [data-act="addKey"]').hidden = true
      $('.setup [data-act="skip"]').textContent = 'Continue'
    }
  }
}
async function enter(user) {
  me = user
  if (me.temporary) return setup('password')
  if (me.admin !== staff) {
    await api('logout')
    login()
    return
  }
  try {
    document.body.classList.toggle('dark', localStorage.theme === 'dark')
  } catch {}
  try {
    await shell()
  } catch (err) {
    if (me) reconnect(err.message)
    else throw err
  }
}
async function authAction(a, el) {
  if (a === 'reconnect') return init()
  if (a === 'eye') {
    let input = el.parentElement.querySelector('input'),
      show = input.type === 'password'
    input.type = show ? 'text' : 'password'
    el.innerHTML = ic(show ? 'EyeOff' : 'Eye')
    el.title = el.ariaLabel = show ? 'Hide password' : 'Show password'
  } else if (a === 'help')
    pop(
      'Sign-in help',
      staff
        ? '<p>Enter your admin email and temporary password, then choose a password with at least 12 characters. If the temporary password expired, the site owner can reset it from a private terminal.</p><p>For a new device, sign in with your password and open Profile → Security.</p>'
        : '<p>Use the email and temporary password your alumni administrator gave you. You’ll choose a new password on first sign-in.</p><p>Lost your password or changed devices? Try your passkey, or ask your administrator to reset access. Never share a passkey or a password.</p>',
    )
  else if (a === 'install') {
    if (installEvent) {
      await installEvent.prompt()
      installEvent = null
    } else
      pop(
        'Install XCoAE',
        '<p><b>Android or desktop</b></p><p>Open this website in Chrome or Edge. Open the browser menu and choose Install app or Add to Home screen.</p><p><b>iPhone or iPad</b></p><p>In Safari, tap Share, then Add to Home Screen.</p>',
      )
  } else if (a === 'passkey' || a === 'addKey') {
    const add = a === 'addKey'
    if ($('#signError')) $('#signError').hidden = true
    const result = await keys.run(add)
    if (!result) return
    if (add) {
      close()
      toast('Passkey added')
      if (!$('.layout')) await enter(me)
    } else await enter(result.me)
  } else if (a === 'skip') {
    keys.clear()
    await enter(me)
  } else if (a === 'logout') {
    await api('logout')
    history.replaceState(null, '', location.pathname)
    login()
  } else if (a === 'close') close()
  else await interact(a, el)
}
async function handle(id, d, f) {
  if (id === 'reauth') {
    await api('reauth', d)
    keys.clear()
    await security()
    return
  }
  if (id === 'login') {
    $('#signError').hidden = true
    await enter((await api('login', d)).me)
  } else if (id === 'password') {
    if (d.next !== d.confirm) throw Error('The passwords do not match.')
    let first = me.temporary
    me = (await api('password', d)).me
    if (first) setup(staff ? 'key' : 'name')
    else {
      close()
      toast('Password updated')
    }
  } else if (id === 'publicName') {
    me = (await api('profile', { ...d, bio: '' })).me
    setup('key')
  } else await save(id, d, f)
}
async function busy(el, fn) {
  if (!el || el.disabled) return
  const group = el.closest('.signin,.setup,dialog')
  if (group?.querySelector('[aria-busy="true"]')) return
  if (group && !['eye', 'help', 'install'].includes(el.dataset.act))
    group.querySelectorAll('.error').forEach((p) => (p.hidden = true))
  el.disabled = true
  el.setAttribute('aria-busy', 'true')
  try {
    await fn()
  } catch (e) {
    if (e.status === 428 && me) return confirmPassword()
    const message =
      e.name === 'NotAllowedError'
        ? 'Passkey request cancelled or unavailable.'
        : e.message || 'Please try again.'
    if (dialog.open) {
      dialog.querySelector('.error')?.remove()
      let p = document.createElement('p')
      p.className = 'error'
      p.textContent = message
      dialog.append(p)
      p.scrollIntoView({ block: 'nearest' })
    } else if ($('#signError')) {
      $('#signError').textContent = message
      $('#signError').hidden = false
    } else toast(message)
  } finally {
    el.disabled = false
    el.removeAttribute('aria-busy')
  }
}
document.addEventListener('click', (e) => {
  let el = e.target.closest('[data-act]')
  if (el) busy(el, () => authAction(el.dataset.act, el))
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  let f = e.target
  busy(f.querySelector('[type="submit"]'), () =>
    handle(f.getAttribute('id'), Object.fromEntries(new FormData(f)), f),
  )
})
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installEvent = e
})
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => {})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload()
})
function reconnect(message) {
  clearInterval(timer)
  close()
  root.innerHTML = `<div class="setup">${brand}<h1>Connection interrupted</h1><p role="alert">${esc(message)}</p>${btn('reconnect', 'RefreshCw', 'Retry connection', 'primary wide')}${btn('logout', 'LogOut', 'Sign out', 'wide')}</div>`
}
async function init() {
  try {
    const data = await api('me')
    if (!data.me || data.me.admin !== staff) return login()
    await enter(data.me)
  } catch (e) {
    if (e.message === 'Please sign in again.') login()
    else reconnect(e.message)
  }
}
init()
const navs = {
  home: ['House', 'Home'],
  explore: ['Search', 'Explore'],
  chat: ['MessageCircleMore', 'Group chat'],
  saved: ['Bookmark', 'Bookmarks'],
  profile: ['UserRound', 'Profile'],
  manage: ['ShieldCheck', 'Manage'],
  thread: ['MessageCircle', 'Discussion'],
  person: ['UserRound', 'Alumni profile'],
}
const avatar = (u) =>
  `<div class="avatar c${u.id?.charCodeAt?.(0) % 5 || 0}">${esc(
    u.display
      .split(' ')
      .map((x) => Array.from(x)[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
  )}</div>`
const when = (t) => {
  let n = Math.max(0, (Date.now() - Date.parse(t)) / 1000)
  return n < 60
    ? 'now'
    : n < 3600
      ? Math.floor(n / 60) + 'm'
      : n < 86400
        ? Math.floor(n / 3600) + 'h'
        : Math.floor(n / 86400) + 'd'
}
const badge = (u) => (u.admin ? ic('BadgeCheck', 17) : '')
const label = (u) =>
  `<strong>${esc(u.display)} ${badge(u)}</strong>${u.batch ? '<small>' + esc(u.batch) + '</small>' : ''}`
const person = (u) =>
  `<button class="person" data-act="person" data-user="${u.id}">${avatar(u)}<div>${label(u)}</div></button>`
const empty = (icon, title, detail = '') =>
  `<div class="empty">${ic(icon, 32)}<h2>${title}</h2><p>${detail}</p></div>`
const tabs = () =>
  ['home', 'explore', 'chat', 'saved', 'profile', ...(staff ? ['manage'] : [])]
    .map((k) =>
      btn(
        'nav',
        ...navs[k],
        'nav',
        'data-view="' + k + '" aria-label="' + navs[k][1] + '"',
      ),
    )
    .join('')
async function shell() {
  const current = me
  info = await api('info')
  if (!me || me !== current) return
  root.innerHTML = `<div class="layout"><aside class="rail">${brand}<nav>${tabs()}</nav>${btn('compose', 'PenLine', 'Post', 'primary wide postBtn', 'aria-label="Create a post"')}<div class="grow"></div>${btn('theme', document.body.classList.contains('dark') ? 'Sun' : 'Moon', 'Appearance', 'util')}${btn('logout', 'LogOut', 'Sign out', 'util')}</aside>
 <section class="stream"><header class="top"></header><div id="content"></div></section>
 <aside class="side"><div class="campus"></div><section><h3>XCoAE Alumni</h3><p>${info.total} alumni · Private network</p>${btn('nav', 'UsersRound', 'Find classmates', 'outline small', 'data-view="explore"')}</section><section><h3>Group chats</h3>${info.rooms
   .slice(0, 5)
   .map((r) =>
     btn('room', 'Hash', esc(r.name), 'channel', 'data-id="' + r.id + '"'),
   )
   .join('')}</section>
 <div class="note">${ic('Clock3', 17)} New posts and messages expire after ${info.hours} hours.</div>${btn('install', 'Download', 'Install app', 'link small')}</aside></div>`
  const id = Number(location.hash.slice(6))
  if (
    location.hash.startsWith('#post-') &&
    Number.isSafeInteger(id) &&
    id > 0 &&
    id < 2147483647
  ) {
    focusPost = id
    await navigate('thread')
  } else await navigate(staff ? 'manage' : 'home')
}
function composer() {
  return `<form id="composer"><div class="row">${avatar(me)}<textarea maxlength="${view === 'chat' ? 1000 : 2000}" aria-label="Write" name="body" placeholder="${view === 'chat' ? 'Message the group…' : view === 'thread' ? 'Post your reply…' : 'What’s happening?'}" rows="2"></textarea></div>
 <div id="preview"></div><div class="row tools"><input type="file" id="file" accept="image/jpeg,image/png,image/webp" hidden>${ib('attach', 'Image', 'Add photo')}<small id="count"></small><div class="grow"></div><button type="submit" class="primary">${view === 'chat' ? ic('Send', 18) + ' Send' : view === 'thread' ? 'Reply' : 'Post'}</button></div></form>`
}
function post(r, compact = false) {
  const id = r.id,
    on = (k) => r.mine.includes(k),
    action = (k, i, title, n = '', active = on(k)) =>
      btn(
        k,
        i,
        String(n),
        'action ' + (active ? k + ' on' : ''),
        'data-id="' +
          id +
          '" aria-label="' +
          title +
          '" title="' +
          title +
          '"' +
          (['like', 'repost', 'bookmark'].includes(k)
            ? ' aria-pressed="' + active + '"'
            : ''),
      )
  return `<article data-item="${id}" data-exp="${Date.parse(r.expires)}"><div class="byline">${person({ ...r, id: r.author })}<small>· ${when(r.created)}</small><div class="grow"></div>${me.admin || r.author === me.id ? ib('remove', 'Trash2', 'Delete', 'muted', 'data-id="' + id + '"') : ''}</div>
 <div class="copy"><div class="body">${esc(r.body)}</div>${r.photo ? '<button class="picture waiting" aria-label="Open photo" data-act="zoom" data-id="' + id + '"><img decoding="async" data-photo="' + id + '" alt="Attached photo"></button>' : ''}
 <div class="actions">${compact ? '' : action('thread', 'MessageCircle', 'Replies', r.replies) + action('repost', 'Repeat2', 'Repost to profile', r.reposts)}${action('like', 'Heart', 'Like', r.likes)}${compact ? '' : action('bookmark', 'Bookmark', 'Bookmark') + action('share', 'Share', 'Share link')}${action('download', 'Download', 'Download')}</div></div></article>`
}
function draw() {
  const chat = view === 'chat',
    thread = view === 'thread'
  $('#items').innerHTML = rows.length
    ? rows.map((r) => post(r, chat || thread)).join('')
    : chat
      ? empty(
          'MessageCircle',
          'Start the conversation',
          'Send the first message to this group.',
        )
      : thread
        ? empty('MessageCircle', 'No replies yet')
        : view === 'saved'
          ? empty(
              'Bookmark',
              'Save a post for later',
              'Bookmarks disappear when the post expires.',
            )
          : view === 'explore'
            ? empty('Search', 'No matching posts')
            : empty(
                'PenLine',
                'No posts yet',
                view === 'home'
                  ? 'Share a campus memory, a question or a job opening.'
                  : '',
              )
  $('#more').hidden = !hasMore
  photos()
}
async function showPhoto(img) {
  const button = img.parentElement
  button.classList.remove('failed')
  button.classList.add('waiting')
  try {
    const src = await pictures.get(Number(img.dataset.photo))
    if (!img.isConnected) return
    img.src = src
    await img.decode()
    button.classList.remove('waiting')
    button.setAttribute('aria-label', 'Open photo')
    return src
  } catch {
    if (!img.isConnected) return
    button.classList.remove('waiting')
    button.classList.add('failed')
    button.setAttribute('aria-label', 'Retry photo')
    img.removeAttribute('src')
  }
}
const observer =
  'IntersectionObserver' in window
    ? new IntersectionObserver(
        (entries) => {
          for (const entry of entries)
            if (entry.isIntersecting) {
              observer.unobserve(entry.target)
              showPhoto(entry.target)
            }
        },
        { rootMargin: '480px' },
      )
    : { observe: showPhoto, disconnect() {} }
function photos() {
  observer.disconnect()
  all('[data-photo]:not([src])').forEach((img) => observer.observe(img))
}
function query() {
  return view === 'chat'
    ? { room }
    : view === 'thread'
      ? { parent: focusPost }
      : view === 'saved'
        ? { saved: true }
        : view === 'person'
          ? { author: selected.id }
          : view === 'profile'
            ? { author: me.id }
            : view === 'explore'
              ? { search }
              : {}
}
let loadNumber = 0,
  loading = false,
  hasMore = false
async function refresh(more = false, quiet = false) {
  if ((quiet && loading) || (more && !rows.length)) return
  const gen = generation,
    load = ++loadNumber
  loading = true
  try {
    const result = await api('list', {
      ...query(),
      ...(more ? { before: rows.at(-1).id } : {}),
    })
    if (gen !== generation || load !== loadNumber) return
    hasMore = result.rows.length === 30
    const key = JSON.stringify(result.rows)
    if (quiet && stamp === key) return
    stamp = key
    rows = more ? [...rows, ...result.rows] : result.rows
    draw()
  } finally {
    if (load === loadNumber) loading = false
  }
}
async function navigate(next) {
  const expected = generation + 1
  try {
    await openView(next)
  } catch (err) {
    if (generation !== expected || !me) return
    const target = $('#items') || $('#content')
    if (!target) throw err
    target.innerHTML =
      empty('RefreshCw', 'Could not load this page', esc(err.message)) +
      '<div class="center">' +
      btn('reload', 'RefreshCw', 'Try again', 'outline') +
      '</div>'
  }
}
async function openView(next) {
  clearInterval(timer)
  observer.disconnect()
  const gen = ++generation
  if (next !== 'thread' && location.hash)
    history.replaceState(null, '', location.pathname)
  rows = []
  attached = null
  stamp = null
  view = next
  all('nav button').forEach((b) => {
    b.classList.toggle('current', b.dataset.view === view)
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  })
  $('.top').innerHTML =
    `<div class="row">${['person', 'thread'].includes(view) ? ib('nav', 'ArrowLeft', 'Home', '', 'data-view="home"') : '<img alt="XCoAE" src="/icon-192.png">'}<h2>${navs[view][1]}</h2></div><div class="row">${ib('reload', 'RefreshCw', 'Refresh')}${ib('menu', 'Menu', 'Menu', 'mobile')}</div>`
  $('#content').innerHTML = '<div class="pending"></div>'
  window.scrollTo(0, 0)
  if (view === 'manage') return management(gen)
  let before = ''
  if (view === 'home') before = composer()
  if (view === 'chat')
    before = `<div class="rooms">${info.rooms.map((r) => btn('room', 'Hash', esc(r.name), room === r.id ? 'current' : '', 'data-id="' + r.id + '"')).join('')}</div>${composer()}`
  if (view === 'explore') {
    const result = await api('people', { search })
    if (gen !== generation) return
    people = result.people
    before = `<form id="search" class="row"><span class="input">${ic('Search')}<input name="query" maxlength="80" placeholder="Search alumni, batches and posts" value="${esc(search)}" aria-label="Search"></span><button type="submit" class="primary">Search</button></form><h3 class="section">People</h3><div class="people">${people.map(person).join('') || '<p>No alumni found.</p>'}</div><h3 class="section">Posts</h3>`
  }
  if (view === 'thread') {
    const r = await api('list', { id: focusPost })
    if (gen !== generation) return
    if (!r.rows.length) {
      $('#content').innerHTML = empty(
        'Clock3',
        'Post unavailable',
        'This post may have been removed or expired.',
      )
      return
    }
    before = '<div id="original">' + post(r.rows[0]) + '</div>' + composer()
  }
  if (view === 'profile' || view === 'person') {
    const self = view === 'profile',
      u = self ? me : selected

    if (gen !== generation) return
    before = `<div class="cover"></div><section class="profile">${avatar(u)}<h2>${esc(u.display)} ${badge(u)}</h2><small>${esc(u.batch)}</small><p>${esc(u.bio)}</p>
  ${self ? `<div class="row wrap">${btn('editProfile', 'PenLine', 'Edit profile', 'outline small')}${btn('security', 'KeyRound', 'Security', 'outline small')}${btn('logout', 'LogOut', 'Sign out', 'small')}</div>` : ''}</section><h3 class="section">Posts & reposts</h3>`
  }
  $('#content').innerHTML =
    before +
    '<div id="items"><div class="pending"></div></div><div class="center"><button id="more" data-act="more" hidden>Load older posts</button></div>'
  await refresh()
  if (['home', 'chat'].includes(view) && generation === gen)
    timer = setInterval(
      () => {
        if (
          !document.hidden &&
          rows.length <= 30 &&
          !document.querySelector('article [aria-busy]') &&
          !dialog.open &&
          window.scrollY < 100
        )
          refresh(false, true).catch(() => {})
      },
      view === 'chat' ? 8500 : 60000,
    )
}
setInterval(() => {
  if (!me) return
  pictures.prune()
  for (const el of all('[data-exp]'))
    if (+el.dataset.exp <= Date.now()) {
      if (el.closest('#original')) {
        if (dialog.querySelector('.full')) close()
        $('#content').innerHTML = empty('Clock3', 'This post expired')
        rows = []
        generation++
        break
      }
      el.remove()
      rows = rows.filter((x) => x.id !== Number(el.dataset.item))
      if (dialog.querySelector('.full')) close()
    }
}, 1000)
window.addEventListener('hashchange', () => {
  if (me && !me.temporary && location.hash.startsWith('#post-')) {
    if (!$('.top') || !/^#post-[1-9]\d*$/.test(location.hash)) return
    focusPost = Number(location.hash.slice(6))
    navigate('thread').catch((e) => toast(e.message))
  }
})
document.addEventListener('visibilitychange', async () => {
  if (!document.hidden && me) {
    try {
      const current = me
      const { me: session } = await api('me')
      if (me !== current) return
      if (!session) login()
      else if (
        session.id !== current.id ||
        session.temporary !== current.temporary
      )
        location.reload()
    } catch {}
  }
})
document.addEventListener('input', (e) => {
  if (e.target.matches('#composer textarea'))
    $('#count').textContent = e.target.value.length + ' / ' + e.target.maxLength
  if (e.target.id === 'memberSearch') showMembers()
})
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'file' || !e.target.files[0]) return
  const gen = generation,
    file = e.target.files[0],
    publish = $('#composer [type=submit]')
  const attach = $('[data-act="attach"]')
  if (publish.disabled) return
  publish.disabled = attach.disabled = true
  const preview = $('#preview')
  preview.setAttribute('aria-busy', 'true')
  try {
    const data = await compressPhoto(file)
    if (gen !== generation) return
    attached = data
    $('#preview').innerHTML =
      '<img alt="Preview" src="' +
      data +
      '">' +
      ib('clear', 'X', 'Remove photo')
  } catch (err) {
    toast(err.message)
  } finally {
    preview.removeAttribute('aria-busy')
    publish.disabled = attach.disabled = false
    e.target.value = ''
  }
})
async function management(gen) {
  const result = await api('members')
  if (gen !== generation) return
  members = result.members
  info.total = members.filter((m) => m.active).length
  if ($('.side p'))
    $('.side p').textContent = info.total + ' alumni · Private network'
  $('#content').innerHTML =
    `<section class="manage"><header><h2>Alumni · ${members.length}</h2>${btn('invite', 'Plus', 'Add alumni', 'primary small')}</header>
 <div class="row wrap">${btn('policy', 'Clock3', info.hours + 'h expiry', 'outline small')}${btn('newRoom', 'MessageCircle', 'New group', 'outline small')}</div>
 <span class="input">${ic('Search', 18)}<input aria-label="Search members" id="memberSearch" placeholder="Find alumni by name, batch or email"></span><div id="students"></div></section>`
  showMembers()
}
function showMembers() {
  const s = $('#memberSearch').value.toLowerCase()
  $('#students').innerHTML =
    members
      .filter((m) =>
        [m.legal_name, m.batch, m.email].join(' ').toLowerCase().includes(s),
      )
      .map(
        (m) =>
          `<button data-act="student" data-user="${m.id}" class="student"><div><strong>${esc(m.legal_name)}</strong><small>${esc(m.email)}</small></div><small>${!m.active ? 'Suspended' : m.temporary ? (Date.parse(m.valid_until) <= Date.now() ? 'Expired' : 'Invited') : 'Active'}</small>${ic('ChevronRight', 18)}</button>`,
      )
      .join('') || empty('UsersRound', 'No alumni found')
}
function editStudent(u) {
  pop(
    u ? 'Edit alumnus' : 'Add alumni',
    `<form id="${u ? 'edit' : 'invite'}">${u ? '<input type="hidden" name="id" value="' + u.id + '">' : ''}${field('Full name', 'name', 'text', u?.legal_name, 'required maxlength="48"')}${field('Date of birth', 'dob', 'date', u?.dob)}${field('Email address', 'email', 'email', u?.email)}${field('Batch (optional)', 'batch', 'text', u?.batch, 'maxlength="24"')}${submit(u ? 'Save changes' : 'Create temporary password')}</form>`,
  )
}
function credentials(email, temp) {
  pop(
    'Temporary password',
    `<p>Share these details privately with the alumnus. This password is shown once and expires in seven days.</p><div class="credential" id="credentials">${location.origin}/\nEmail: ${esc(email)}\nPassword: ${esc(temp)}</div>${btn('copy', 'Copy', 'Copy sign-in details', 'primary wide')}`,
  )
}
async function save(id, d, f) {
  if (id === 'composer') {
    if (!d.body.trim() && !attached)
      throw Error('Write something or add a photo.')
    const gen = generation
    const textarea = f.querySelector('textarea'),
      fileButton = f.querySelector('[data-act="attach"]')
    const clearPhoto = f.querySelector('[data-act=clear]')
    if (clearPhoto) clearPhoto.disabled = true
    textarea.readOnly = fileButton.disabled = true
    let sent
    try {
      sent = await api('write', {
        body: d.body,
        image: attached,
        room: view === 'chat' ? room : null,
        parent: view === 'thread' ? focusPost : null,
      })
    } finally {
      textarea.readOnly = fileButton.disabled = false
      if (clearPhoto) clearPhoto.disabled = false
    }
    if (gen !== generation) return
    if (attached) pictures.put(sent.id, attached, sent.expires)
    f.reset()
    attached = null
    $('#preview').innerHTML = ''
    $('#count').textContent = ''
    try {
      if (view === 'thread') await navigate('thread')
      else await refresh()
    } catch {
      toast('Sent. Refresh to see the latest posts.')
    }
  } else if (id === 'search') {
    search = d.query.trim()
    await navigate('explore')
  } else if (id === 'editProfile') {
    me = (await api('profile', d)).me
    close()
    await navigate('profile')
  } else if (id === 'invite' || id === 'edit') {
    const data = await api(id, d)
    close()
    if (data.temp) credentials(d.email, data.temp)
    await navigate('manage')
    if (!data.temp) toast('Details updated')
  } else if (id === 'policy' || id === 'room') {
    await api(id, id === 'policy' ? { hours: Number(d.hours) } : d)
    close()
    await shell()
    toast('Saved')
  }
}
async function interact(a, el) {
  const id = Number(el.dataset.id),
    u = members.find((m) => m.id === el.dataset.user)
  if (
    a === 'nav' ||
    a === 'reload' ||
    a === 'room' ||
    a === 'thread' ||
    a === 'compose'
  ) {
    if (
      a === 'nav' &&
      view === el.dataset.view &&
      $('#items') &&
      !$('#items .error')
    ) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      if (view === 'home' || view === 'chat') return refresh()
    }
    if (a === 'room') room = id
    if (a === 'thread') {
      focusPost = id
      history.replaceState(null, '', location.pathname + '#post-' + id)
    }
    if (a === 'reload') {
      if ($('#items') && ['home', 'chat'].includes(view)) return refresh()
      const gen = generation
      const updated = await api('info')
      if (gen !== generation) return
      info = updated
    }
    if (a === 'compose' && view === 'home') window.scrollTo(0, 0)
    else
      await navigate(
        a === 'reload'
          ? view
          : a === 'room'
            ? 'chat'
            : a === 'compose'
              ? 'home'
              : a === 'thread'
                ? 'thread'
                : el.dataset.view,
      )
    if (a === 'compose') $('#composer textarea')?.focus()
  } else if (a === 'theme') {
    close()
    const theme = document.body.classList.toggle('dark') ? 'dark' : 'light'
    try {
      localStorage.theme = theme
    } catch {}
    $('.rail [data-act="theme"]').innerHTML =
      ic(theme === 'dark' ? 'Sun' : 'Moon') + '<span>Appearance</span>'
  } else if (a === 'menu')
    pop(
      'Menu',
      btn('theme', 'Moon', 'Change appearance', 'wide') +
        btn('security', 'Fingerprint', 'Account security', 'wide') +
        btn('install', 'Download', 'Install app', 'wide') +
        btn('logout', 'LogOut', 'Sign out', 'wide'),
    )
  else if (a === 'person') {
    if (el.dataset.user === me.id) return navigate('profile')
    const gen = generation
    const target = (await api('person', { id: el.dataset.user })).person
    if (gen !== generation) return
    if (!target) throw Error('This profile is unavailable.')
    selected = target
    await navigate('person')
  } else if (a === 'more') await refresh(true)
  else if (a === 'attach') $('#file').click()
  else if (a === 'clear') {
    attached = null
    $('#preview').innerHTML = ''
  } else if (['like', 'bookmark', 'repost'].includes(a)) {
    const on = !el.classList.contains('on'),
      item = rows.find((r) => r.id === id)
    await api('react', { id, kind: a, on })
    stamp = null
    if (!el.isConnected) return
    el.classList.toggle('on', on)
    el.classList.toggle(a, on)
    el.setAttribute('aria-pressed', on)
    if (item)
      item.mine = on ? [...item.mine, a] : item.mine.filter((x) => x !== a)
    if (a !== 'bookmark') {
      const n = Number(el.querySelector('span').textContent) + (on ? 1 : -1)
      el.querySelector('span').textContent = n
      if (item) item[a + 's'] = n
    }
    if (a === 'bookmark') {
      toast(on ? 'Bookmarked' : 'Bookmark removed')
      if (view === 'saved') await refresh()
    }
    if (a === 'repost') {
      toast(on ? 'Reposted to your profile' : 'Repost removed')
      if (view === 'profile' && !on) await refresh()
    }
  } else if (a === 'remove') {
    if (confirm('Delete this item and its replies?')) {
      await api('remove', { id })
      pictures.remove(id)
      if (view === 'thread' && id === focusPost) await navigate('home')
      else await refresh()
    }
  } else if (a === 'zoom') {
    const img = el.querySelector('img')
    const src = img.getAttribute('src') || (await showPhoto(img))
    if (src && el.isConnected)
      pop('Photo', '<img class="full" alt="Full photo" src="' + esc(src) + '">')
  } else if (a === 'share') {
    const url = location.origin + '/#post-' + id
    if (navigator.share) {
      try {
        await navigator.share({ title: 'XCoAE · Alumni post', url })
        return
      } catch (err) {
        if (err.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast('Private link copied')
    } catch {
      pop(
        'Private post link',
        field('Copy link', 'url', 'text', url, 'readonly'),
      )
      $('dialog input').select()
    }
  } else if (a === 'download') {
    const article = el.closest('article'),
      img = article.querySelector('img'),
      link = document.createElement('a')
    link.href = img
      ? img.getAttribute('src') || (await pictures.get(id))
      : URL.createObjectURL(
          new Blob([article.querySelector('.body').textContent], {
            type: 'text/plain',
          }),
        )
    link.download =
      'XCoAE-' +
      id +
      (img
        ? link.href.startsWith('data:image/jpeg')
          ? '.jpg'
          : '.webp'
        : '.txt')
    link.click()
    if (!img) setTimeout(() => URL.revokeObjectURL(link.href), 1500)
  } else if (a === 'editProfile')
    pop(
      'Edit profile',
      `<form id="editProfile">${field('Display name', 'display', 'text', me.display, 'required maxlength="48"')}<label>Bio<textarea name="bio" rows="3" maxlength="160">${esc(me.bio)}</textarea></label>${submit('Save profile')}</form>`,
    )
  else if (a === 'security') await security()
  else if (a === 'change')
    pop(
      'Change password',
      '<form id="password">' +
        pass('Current password', 'current') +
        pass('New password', 'next', true) +
        pass('Confirm password', 'confirm', true) +
        submit('Update password') +
        '</form>',
    )
  else if (a === 'forget' && confirm('Remove this passkey?')) {
    await api('forget', { id: el.dataset.key })
    keys.clear()
    await security()
  } else if (a === 'policy')
    pop(
      'Content expiry',
      `<p>Choose 28 to 168 hours for new posts and messages. Replies and reactions expire with their parent. Existing deadlines stay unchanged.</p><form id="policy">${field('Hours', 'hours', 'number', info.hours, 'min="28" max="168" required')}${submit('Save duration')}</form>`,
    )
  else if (a === 'newRoom')
    pop(
      'New group chat',
      '<p>All alumni can join this conversation.</p><form id="room">' +
        field('Group name', 'name', 'text', '', 'required maxlength="36"') +
        submit('Create group') +
        '</form>',
    )
  else if (a === 'invite') editStudent()
  else if (a === 'edit') editStudent(u)
  else if (a === 'student') {
    const action = (k, i, t, c = '') =>
      btn(k, i, t, 'wide ' + c, 'data-user="' + u.id + '"')
    pop(
      esc(u.legal_name),
      `<p>${esc(u.email)}<br>Date of birth · ${esc(u.dob)}<br>Batch · ${esc(u.batch) || 'Unspecified'}</p>${action('edit', 'PenLine', 'Edit details')}${action('reset', 'KeyRound', 'Reset sign-in')}${action('active', 'ShieldCheck', u.active ? 'Suspend access' : 'Restore access')}${action('destroy', 'Trash2', 'Delete account', 'danger')}`,
    )
  } else if (['reset', 'active', 'destroy'].includes(a)) {
    const warn =
      a === 'destroy'
        ? 'Permanently delete this account and all its content?'
        : a === 'reset'
          ? 'Revoke passkeys and issue a new temporary password?'
          : 'Change access and end active sessions?'
    if (!confirm(warn)) return
    const data = await api(a, { id: u.id, active: !u.active })
    close()
    if (data.temp) credentials(u.email, data.temp)
    await navigate('manage')
    if (!data.temp) toast('Updated')
  } else if (a === 'copy') {
    try {
      await navigator.clipboard.writeText($('#credentials').textContent)
    } catch {
      const r = document.createRange()
      r.selectNodeContents($('#credentials'))
      const sel = getSelection()
      sel.removeAllRanges()
      sel.addRange(r)
      throw Error('Copy the selected sign-in details manually.')
    }
    el.textContent = 'Copied'
  }
}

function confirmPassword() {
  pop(
    'Confirm your password',
    '<p>Confirm your identity to manage passkeys. You can stay signed in.</p><form id="reauth">' +
      pass() +
      submit('Continue') +
      '</form>',
  )
}
async function security() {
  const gen = generation
  const data = await api('keys')
  if (gen !== generation) return
  pop(
    'Account security',
    `<p>${esc(me.email)}</p><h3>Passkeys</h3>
   <p>Sign in with your fingerprint, face or device PIN on ${esc(location.hostname)}.</p>
   ${data.keys.map((k, i) => `<div class="row between keyrow">Passkey ${i + 1} · ${new Date(k.added).toLocaleDateString()}${ib('forget', 'Trash2', 'Remove passkey', 'danger', 'data-key="' + esc(k.id) + '"')}</div>`).join('')}
   ${keys.supported() ? btn('addKey', 'Fingerprint', 'Add passkey', 'wide outline') : '<p>Open this site in a passkey-enabled browser to add a key.</p>'}
   ${btn('change', 'KeyRound', 'Change password', 'wide')}`,
  )
  if (data.recent && data.keys.length < 10) keys.prepare()
}
