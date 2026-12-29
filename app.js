import { pageStore } from './lib/pages.js'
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
  Settings,
  Reply,
  Camera,
  AtSign,
  Cake,
  ChevronDown,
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
  Settings,
  Reply,
  Camera,
  AtSign,
  Cake,
  ChevronDown,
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
const pages = pageStore(api)
let initialRead,
  latestSeen = 0,
  firstPage = null,
  startInfo = null,
  quoted = null,
  original = null,
  chatPolling = false,
  lastType = 0,
  prevView = 'home'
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
let sessionEpoch = 0,
  signingOut = false
async function api(action, args = {}) {
  const epoch = sessionEpoch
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
  if (epoch !== sessionEpoch) throw Error('Session changed.')
  if (res.status === 401 && me && !signingOut) login()
  if (data.error || !res.ok)
    throw Object.assign(Error(data.error || 'Please try again.'), {
      status: res.status,
    })
  if (['react', 'write', 'remove', 'revise'].includes(action)) {
    pages.changed(action, args, data)
    if (!loading) ++loadNumber
  }
  if (
    [
      'profile',
      'portrait',
      'edit',
      'invite',
      'active',
      'destroy',
      'reset',
    ].includes(action)
  )
    pages.clear()
  return data
}
function login() {
  sessionEpoch++
  resetExtras()
  firstPage = startInfo = null
  keys.clear()
  pictures.clear()
  pages.clear()
  directoryPeople = []
  directorySearch = ''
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
 <form id="login">${field('Email address', 'email', 'email', '', 'required autocomplete="username webauthn" inputmode="email" autocapitalize="none" maxlength="254"', 'Mail', 'you@example.com')}
 ${pass()}
 <div id="signError" class="error" role="alert" hidden></div>${submit('Sign in', 'ArrowRight')}</form>
 <div class="or">or</div>${btn('passkey', 'Fingerprint', 'Sign in with passkey', 'outline wide')}
 <div class="help">Need help signing in? ${btn('help', '', 'Get help', 'link')}</div></div>
 <footer>${ic('LockKeyhole', 15)} Private network · ${staff ? 'Staff' : 'Invited alumni'} only · v1.3 Astra</footer></section></div>`
  if (keys.supported()) keys.prepare(false)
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
    document.body.classList.toggle(
      'dark',
      localStorage.theme
        ? localStorage.theme === 'dark'
        : matchMedia('(prefers-color-scheme: dark)').matches,
    )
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
    signingOut = true
    try {
      await api('logout')
    } finally {
      signingOut = false
    }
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
navigator.serviceWorker?.addEventListener('message', (event) => {
  if (
    event.data?.type !== 'open-alerts' ||
    !me ||
    me.temporary ||
    !$('.layout')
  )
    return
  if (dialog.open || attached || $('#composer textarea')?.value.trim())
    return toast('Open Notifications to check your activity.')
  navigate('alerts')
})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    login()
    init()
  }
})
function reconnect(message) {
  clearInterval(timer)
  close()
  root.innerHTML = `<div class="setup">${brand}<h1>Connection interrupted</h1><p role="alert">${esc(message)}</p>${btn('reconnect', 'RefreshCw', 'Retry connection', 'primary wide')}${btn('logout', 'LogOut', 'Sign out', 'wide')}</div>`
}
async function init() {
  try {
    const data = await api('start', { home: !location.hash })
    firstPage = data.rows
    startInfo = data.info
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
  person: ['UserRound', 'Profile'],
  directory: ['UsersRound', 'Members'],
  member: ['UserRound', 'Profile'],
  alerts: ['Bell', 'Notifications'],
}
const avatar = (u) =>
  `<div class="avatar c${u.id?.charCodeAt?.(0) % 5 || 0}">${esc(
    u.display
      .split(' ')
      .map((x) => Array.from(x)[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
  )}${u.portrait ? '<img alt="" data-portrait="' + esc(u.portrait) + '">' : ''}</div>`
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
  if (!startInfo && !staff && !location.hash) {
    const data = await api('start', { home: true })
    if (!data.me || data.me.id !== me?.id) return login()
    firstPage = data.rows
    startInfo = data.info
  }
  info = startInfo || (await api('info'))
  startInfo = null
  if (!me || me !== current) return
  root.innerHTML = `<div class="layout"><aside class="rail">${brand}<nav>${tabs()}</nav>${btn('compose', 'PenLine', 'Post', 'primary wide postBtn', 'aria-label="Create a post"')}<div class="grow"></div>${btn('theme', document.body.classList.contains('dark') ? 'Sun' : 'Moon', 'Appearance', 'util')}${btn('logout', 'LogOut', 'Sign out', 'util')}</aside>
 <section class="stream"><header class="top"></header><div id="content"></div></section>
 <aside class="side"><section><h3>XCoAE Alumni</h3><p>${info.total} alumni · Private network</p>${btn('nav', 'UsersRound', 'View members', 'outline small', 'data-view="directory"')}</section><section><h3>Group chats</h3>${info.rooms
   .slice(0, 5)
   .map((r) =>
     btn(
       'room',
       'MessageCircle',
       esc(r.name),
       'channel',
       'data-id="' + r.id + '"',
     ),
   )
   .join('')}</section>
 <div class="note">${ic('Clock3', 17)} New posts and messages expire after ${info.hours} hours.</div>${btn('install', 'Download', 'Install app', 'link small')}</aside></div>`
  startExtras()
  // Warm the personal tab without delaying Home or decoding its photos.
  if (!location.hash && !staff)
    setTimeout(() => {
      if (
        me === current &&
        !signingOut &&
        !document.hidden &&
        view === 'home' &&
        !pages.peek('list', { author: me.id })
      )
        pages.fetchPage('list', { author: me.id }).catch(() => {})
    }, 350)
  const id = Number(location.hash.slice(6))
  if (
    location.hash.startsWith('#post-') &&
    Number.isSafeInteger(id) &&
    id > 0 &&
    id < 2147483647
  ) {
    focusPost = id
    await navigate('thread')
  } else
    await navigate(
      location.hash === '#alerts' ? 'alerts' : staff ? 'manage' : 'home',
    )
}
function composer() {
  return `<form id="composer"><div id="quoting" hidden></div><div class="row">${avatar(me)}<textarea maxlength="${view === 'chat' ? 1000 : 2000}" aria-label="Write" name="body" placeholder="${view === 'chat' ? 'Message the group…' : view === 'thread' ? 'Post your reply…' : 'What’s happening?'}" rows="2"></textarea></div>
 <div id="suggest"></div><div id="preview"></div><div class="row tools"><input type="file" id="file" multiple accept="image/jpeg,image/png,image/webp" hidden>${ib('attach', 'Image', 'Add photo')}${ib('mention', 'AtSign', 'Mention a member')}<small id="count"></small><div class="grow"></div><button type="submit" aria-label="${view === 'chat' ? 'Send message' : view === 'thread' ? 'Reply' : 'Post'}" class="primary">${view === 'chat' ? ic('Send', 18) + ' Send' : view === 'thread' ? 'Reply' : 'Post'}</button></div></form>`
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
  const mine = r.author === me.id,
    chat = view === 'chat',
    quote = r.quote && Date.parse(r.quote.expires) > Date.now() ? r.quote : null
  return `<article class="${chat ? 'bubble ' + (mine ? 'outgoing' : 'incoming') : compact ? 'comment' : ''}" data-item="${id}" data-exp="${Date.parse(r.expires)}"><div class="byline">${person({ ...r, id: r.author })}<small>${chat ? new Date(r.created).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '· ' + when(r.created)}${r.edited ? ' · edited' : ''}</small><div class="grow"></div>${mine ? ib('revise', 'PenLine', 'Edit', 'muted', 'data-id="' + id + '"') : ''}${me.admin || r.author === me.id ? ib('remove', 'Trash2', 'Delete', 'muted', 'data-id="' + id + '"') : ''}</div>
 <div class="copy">${quote ? '<blockquote data-until="' + Date.parse(quote.expires) + '"><b>' + esc(quote.display) + '</b>' + rich(quote.text || 'Photo') + '</blockquote>' : ''}<div class="body">${rich(r.body)}</div>${r.photo ? albumMarkup(r) : ''}
 <div class="actions">${compact ? action('quote', 'Reply', 'Reply', 'Reply') : action('thread', 'MessageCircle', 'Replies', r.replies) + action('repost', 'Repeat2', 'Repost to profile', r.reposts)}${action('like', 'Heart', 'Like', r.likes)}${compact ? '' : action('bookmark', 'Bookmark', 'Bookmark') + action('share', 'Share', 'Share link')}${action('download', 'Download', 'Download')}</div></div></article>`
}
function draw() {
  const chat = view === 'chat',
    thread = view === 'thread'
  $('#items').innerHTML = rows.length
    ? (chat ? [...rows].reverse() : rows)
        .map((r) => post(r, chat || thread))
        .join('')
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
  paintFaces()
  photos()
}
const photoKey = (id, slot = 0) => (slot ? id + ':' + slot : id)
function albumMarkup(r) {
  const n = r.photoCount || 1
  const tiles = Array.from(
    { length: Math.min(n, 4) },
    (_, slot) =>
      `<button type="button" class="picture waiting" aria-label="Open photo ${slot + 1} of ${n}" data-act="zoom" data-id="${r.id}" data-slot="${slot}"><img decoding="async" data-photo="${photoKey(r.id, slot)}" alt="Photo ${slot + 1} of ${n}">${slot === 3 && n > 4 ? '<span class="remaining">+' + (n - 4) + '</span>' : ''}</button>`,
  ).join('')
  return n === 1
    ? tiles
    : `<div class="album grid${Math.min(n, 4)}">${tiles}</div>`
}
let galleryVersion = 0
async function openAlbum(id, slot) {
  const item =
    rows.find((r) => r.id === id) || (original?.id === id ? original : null)
  if (!item || Date.parse(item.expires) <= Date.now())
    throw Error('This post expired.')
  const n = item.photoCount || 1,
    gen = generation,
    version = ++galleryVersion
  const step = (to, icon, title) =>
    ib(
      'albumStep',
      icon,
      title,
      '',
      `data-id="${id}" data-slot="${(to + n) % n}"`,
    )
  if (!dialog.open) pop('Photo', '<div class="pending"></div>')
  let src
  try {
    src = await pictures.get(photoKey(id, slot))
  } catch (e) {
    if (version === galleryVersion && dialog.open)
      pop(
        'Photo unavailable',
        btn(
          'albumStep',
          'RefreshCw',
          'Try again',
          'outline',
          `data-id="${id}" data-slot="${slot}"`,
        ),
      )
    return
  }
  if (
    !dialog.open ||
    gen !== generation ||
    version !== galleryVersion ||
    Date.parse(item.expires) <= Date.now()
  )
    return
  const title = n > 1 ? `Photo ${slot + 1} of ${n}` : 'Photo'
  const file =
    'XCoAE-' +
    id +
    '-' +
    (slot + 1) +
    (src.startsWith('data:image/jpeg') ? '.jpg' : '.webp')
  pop(
    title,
    `<img class="full albumFull" alt="${title}" src="${esc(src)}"><div class="albumControls">${n > 1 ? step(slot - 1, 'ArrowLeft', 'Previous photo') : ''}<a class="outline small" download="${file}" href="${esc(src)}">${ic('Download', 18)} Save photo</a>${n > 1 ? step(slot + 1, 'ArrowRight', 'Next photo') : ''}</div>`,
  )
  if (n > 1) {
    const image = dialog.querySelector('.albumFull')
    let start
    image.ontouchstart = (e) => {
      start = e.touches[0].clientX
    }
    image.ontouchend = (e) => {
      const dx = e.changedTouches[0].clientX - start
      if (Math.abs(dx) > 44)
        dialog
          .querySelector(
            dx < 0
              ? '[aria-label="Next photo"]'
              : '[aria-label="Previous photo"]',
          )
          .click()
    }
    if (n > 4 && slot >= 3 && slot + 1 < n)
      pictures.get(photoKey(id, slot + 1)).catch(() => {})
  }
}
function previewPhotos() {
  $('#preview').innerHTML = (attached || [])
    .map(
      (src, i) =>
        `<span class="draftTile"><img alt="Preview ${i + 1}" src="${src}">${ib('clear', 'X', 'Remove photo ' + (i + 1), '', `data-slot="${i}"`)}</span>`,
    )
    .join('')
}
async function showPhoto(img) {
  const button = img.parentElement
  img.dataset.loading = '1'
  button.classList.remove('failed')
  button.classList.add('waiting')
  try {
    const src = await pictures.get(
      img.dataset.photo.includes(':')
        ? img.dataset.photo
        : Number(img.dataset.photo),
    )
    if (!img.isConnected) return
    img.src = src
    await img.decode()
    button.classList.remove('waiting')
    button.setAttribute('aria-label', 'Open ' + img.alt)
    return src
  } catch {
    if (!img.isConnected) return
    button.classList.remove('waiting')
    button.classList.add('failed')
    button.setAttribute('aria-label', 'Retry photo')
    img.removeAttribute('src')
  } finally {
    delete img.dataset.loading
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
  all('[data-photo]:not([src])').forEach((img, i) => {
    if (img.dataset.loading) return
    if (i < 4 && img.getBoundingClientRect().top < innerHeight + 160)
      showPhoto(img)
    else observer.observe(img)
  })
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
function paintThread(item) {
  original = item
  $('#original').innerHTML = post(item)
  $('#replyCount').textContent = item.replies
  paintFaces()
  photos()
}
async function refresh(more = false, quiet = false, revisit = false) {
  if ((quiet && loading) || (more && !rows.length)) return
  const gen = generation,
    load = ++loadNumber,
    args = query()
  const thread = view === 'thread' && !more
  if (thread) args.thread = true
  const current = () => gen === generation && load === loadNumber
  let painted = false
  function render(result) {
    if (!current()) return
    if (thread) {
      if (
        !result.original ||
        Date.parse(result.original.expires) <= Date.now()
      ) {
        original = null
        $('#content').innerHTML = empty(
          'Clock3',
          'Post unavailable',
          'This post may have been removed or expired.',
        )
        return
      }
      if (JSON.stringify(original) !== JSON.stringify(result.original))
        paintThread(result.original)
    }
    const fresh = result.rows.filter((r) => Date.parse(r.expires) > Date.now())
    if (!more) latestSeen = fresh[0]?.id || 0
    hasMore = result.rows.length === 30
    const key = JSON.stringify(fresh)
    if ((quiet || painted) && stamp === key) return
    stamp = key
    rows = more ? [...rows, ...fresh] : fresh
    const list = $('#items'),
      height = list.scrollHeight,
      top = list.scrollTop
    draw()
    if (view === 'chat') {
      if (more) list.scrollTop += list.scrollHeight - height
      else
        list.scrollTop =
          painted && height - top - list.clientHeight > 110
            ? top
            : list.scrollHeight
    }
    painted = true
  }
  loading = true
  try {
    if (view === 'home' && firstPage) {
      const initial = { rows: firstPage }
      firstPage = null
      pages.put('list', {}, initial)
      render(initial)
      return
    }
    const hit = revisit && pages.peek('list', args)
    if (hit) render(hit)
    if (painted && pages.isFresh('list', args)) return
    const request = more
      ? api('list', { ...args, before: rows.at(-1).id })
      : pages.fetchPage('list', args)
    if (painted) {
      // A background check must not hold down a tab or block posting.
      request.then(render).catch(() => {
        if (current()) toast('Could not refresh. Showing recent posts.')
      })
      return
    }
    render(await request)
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
  const from = view
  const openedPost =
    next === 'thread' &&
    (rows.find((r) => r.id === focusPost) ||
      (original?.id === focusPost && original))
  ++loadNumber
  loading = false
  if (next !== 'thread' && location.hash)
    history.replaceState(null, '', location.pathname)
  rows = []
  attached = null
  stamp = null
  if (next === 'person' || next === 'thread') {
    if (!['person', 'thread'].includes(view)) prevView = view || 'home'
  }
  quoted = original = null
  clearTimeout(mentionTimer)
  hasMore = false
  view = next
  $('.stream').dataset.view = view
  all('nav button').forEach((b) => {
    b.classList.toggle('current', b.dataset.view === view)
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  })
  $('.top').innerHTML =
    `<div class="row">${['person', 'thread', 'alerts', 'directory', 'member'].includes(view) ? ib('nav', 'ArrowLeft', 'Back', '', 'data-view="' + (view === 'member' ? 'directory' : ['person', 'thread'].includes(view) ? prevView : 'home') + '"') : '<img alt="XCoAE" src="/icon-192.png">'}<h2>${navs[view][1]}</h2></div>
  <div class="row">${ib('nav', 'UsersRound', 'Members', '', 'data-view="directory"')}${ib('nav', 'Bell', 'Notifications', 'bell', 'data-view="alerts"')}${ib('reload', 'RefreshCw', 'Refresh')}${ib('menu', view === 'profile' ? 'Settings' : 'Menu', view === 'profile' ? 'Settings' : 'Menu')}</div>`
  unread()
  $('#content').innerHTML = '<div class="pending"></div>'
  window.scrollTo(0, 0)
  if (view === 'manage') return management(gen)
  let before = ''
  if (view === 'home') before = composer()
  if (view === 'directory')
    return directory(
      gen,
      from === 'member' || from === 'directory' ? directorySearch : '',
    )
  if (view === 'member') return memberCard(gen)
  if (view === 'alerts') return inbox(gen)
  if (view === 'chat') {
    const group = info.rooms.find((x) => x.id === room) || info.rooms[0]
    room = group.id
    before = `<div class="chatHead"><button data-act="group"><span class="groupLogo">${ic('UsersRound')}</span><div><b>${esc(group.name)}</b><small id="typing" aria-live="polite">Group info · ${info.total} alumni</small></div></button>${ib('rooms', 'ChevronDown', 'Switch group')}${ib('notifications', 'Bell', 'Group notifications')}</div>`
    api('group', { room })
      .then((g) => {
        if (gen === generation && g.logo) logo(g.logo)
      })
      .catch(() => {})
  }
  if (view === 'explore') {
    before = `<form id="search" class="row"><span class="input">${ic('Search')}<input name="query" maxlength="80" placeholder="Search alumni, batches and posts" value="${esc(search)}" aria-label="Search"></span><button type="submit" class="primary">Search</button></form><h3 class="section">People</h3><div class="people"></div><h3 class="section">Posts</h3>`
  }
  if (view === 'thread') {
    before =
      '<div id="original"></div><h3 class="section">Replies <span id="replyCount"></span></h3>' +
      composer()
  }
  if (view === 'profile' || view === 'person') {
    const self = view === 'profile',
      u = self ? me : selected

    if (gen !== generation) return
    before = `<section class="profile"><div class="faceEdit">${avatar(u)}${self ? ib('portrait', 'Camera', 'Change profile picture', 'primary') : ''}</div><h2>${esc(u.display)} ${badge(u)}</h2><small>${esc(u.batch)}</small><p>${esc(u.bio)}</p>${self ? '<details><summary>Private details</summary>' + esc(u.email) + '<br>' + esc(u.phone || 'No phone number') + '<br>' + esc(u.dob || 'No birthday set') + '</details>' : ''}
  ${self ? `<div class="row wrap">${btn('editProfile', 'PenLine', 'Edit profile', 'outline small')}${btn('security', 'KeyRound', 'Security', 'outline small')}${btn('logout', 'LogOut', 'Sign out', 'small')}</div>` : ''}</section><h3 class="section">Posts & reposts</h3>`
  }
  $('#content').innerHTML =
    before +
    '<div id="items"><div class="pending"></div></div><div class="center"><button id="more" data-act="more" hidden>Load older posts</button></div>'
  if (view === 'chat') {
    const list = $('#items'),
      older = $('#more').parentElement
    list.before(older)
    $('#more').textContent = 'Earlier messages'
    list.insertAdjacentHTML('afterend', composer())
  }
  paintFaces()
  if (
    view === 'thread' &&
    openedPost &&
    Date.parse(openedPost.expires) > Date.now()
  )
    paintThread(openedPost)
  if (view === 'explore') {
    const args = { search, offset: 0 }
    const paint = (data) => {
      if (gen !== generation) return
      people = data.people
      $('.people').innerHTML =
        people.map(person).join('') || '<p>No alumni found.</p>'
      paintFaces()
    }
    const cached = pages.peek('people', args)
    if (cached) paint(cached)
    pages
      .fetchPage('people', args)
      .then(paint)
      .catch(() => {
        if (gen === generation && !cached)
          $('.people').textContent = 'Could not load members.'
      })
  }
  initialRead = refresh(false, false, true)
  await initialRead
  let tick = 0
  if (['home', 'chat'].includes(view) && gen === generation)
    timer = setInterval(
      () => {
        if (
          document.hidden ||
          dialog.open ||
          loading ||
          $('article [aria-busy]') ||
          $('#composer [aria-busy]')
        )
          return
        if (view === 'chat' || window.scrollY < 100) {
          if (view === 'home' && ++tick % 6 === 0 && rows.length <= 30)
            refresh(false, true).catch(() => {})
          else pulse(gen).catch(() => {})
        }
      },
      view === 'chat' ? 2200 : 6000,
    )
}
setInterval(() => {
  if (!me) return
  pictures.prune()
  for (const el of all('blockquote[data-until]'))
    if (+el.dataset.until <= Date.now()) el.remove()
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
  if (view === 'chat' && e.target.matches('#composer textarea')) {
    e.target.style.height = 'auto'
    e.target.style.height =
      Math.min(140, Math.max(44, e.target.scrollHeight)) + 'px'
  }
  if (e.target.matches('#composer textarea'))
    $('#count').textContent = e.target.value.length + ' / ' + e.target.maxLength
  if (e.target.matches('#composer textarea,#revise textarea'))
    suggestNames(e.target)
  if (
    e.target.matches('#composer textarea') &&
    view === 'chat' &&
    e.target.value.trim() &&
    Date.now() - lastType > 3200
  ) {
    lastType = Date.now()
    api('typing', { room }).catch(() => {})
  }
  if (e.target.id === 'memberSearch') showMembers()
})
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'file' || !e.target.files[0]) return
  const gen = generation,
    files = Array.from(e.target.files),
    publish = $('#composer [type=submit]')
  const attach = $('[data-act="attach"]')
  if (publish.disabled) return
  publish.disabled = attach.disabled = true
  const preview = $('#preview')
  preview.setAttribute('aria-busy', 'true')
  try {
    if (files.length + (attached?.length || 0) > 8)
      throw Error('Choose up to 8 photos in a post.')
    const results = []
    for (let i = 0; i < files.length; i += 2) {
      const part = await Promise.all(
        files.slice(i, i + 2).map((file) => compressPhoto(file, false, true)),
      )
      if (gen !== generation) return
      results.push(...part)
    }
    attached = [...(attached || []), ...results]
    previewPhotos()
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
  if (await extraSave(id, d, f)) return
  if (id === 'composer') {
    if (!d.body.trim() && !attached)
      throw Error('Write something or add a photo.')
    const gen = generation
    if (loading && !rows.length) {
      const pending = initialRead
      if (pending) await pending
      if (gen !== generation) return
    }
    const textarea = f.querySelector('textarea'),
      fileButton = f.querySelector('[data-act="attach"]')
    const clearPhoto = f.querySelector('[data-act=clear]')
    if (clearPhoto) clearPhoto.disabled = true
    textarea.readOnly = fileButton.disabled = true
    let sent
    const fingerprint = JSON.stringify([d.body, quoted?.id])
    if (f.last !== fingerprint || f.album !== attached) {
      f.album = attached
      f.last = fingerprint
      f.sendKey = crypto.randomUUID()
    }
    const sending = document.createElement('div')
    sending.className = 'sendingPost'
    sending.setAttribute('role', 'status')
    sending.innerHTML =
      '<strong>' +
      esc(me.display) +
      '</strong><small>Sending…</small><p>' +
      esc(d.body.trim() || 'Photo') +
      '</p>'
    if (view !== 'chat') {
      $('#items').before(sending)
      f.classList.add('sending')
    }
    try {
      sent = await api('write', {
        body: encodeMentions(f, d.body),
        quoted: quoted?.id,
        requestId: f.sendKey,
        images: attached || [],
        room: view === 'chat' ? room : null,
        parent: view === 'thread' ? focusPost : null,
      })
    } finally {
      sending.remove()
      f.classList.remove('sending')
      textarea.readOnly = fileButton.disabled = false
      if (clearPhoto) clearPhoto.disabled = false
    }
    if (gen !== generation) return
    if (attached)
      attached.forEach((image, slot) =>
        pictures.put(photoKey(sent.id, slot), image, sent.expires),
      )
    f.reset()
    textarea.style.height = ''
    delete f.album
    delete f.last
    f.tags = null
    clearQuote()
    $('#suggest').innerHTML = ''
    attached = null
    $('#preview').innerHTML = ''
    $('#count').textContent = ''
    ++loadNumber
    loading = false
    stamp = null
    rows = [sent, ...rows.filter((x) => x.id !== sent.id)].sort(
      (a, b) => b.id - a.id,
    )
    if (view === 'thread' && original) {
      $('#replyCount').textContent = ++original.replies
      $('#original [data-act=thread] span').textContent = original.replies
    }
    const list = $('#items')
    if (
      list.querySelector('.pending') ||
      list.querySelector('.empty') ||
      list.querySelector('[data-item="' + sent.id + '"]')
    )
      draw()
    else {
      list.insertAdjacentHTML(
        view === 'chat' ? 'beforeend' : 'afterbegin',
        post(sent, view !== 'home'),
      )
      photos()
      paintFaces()
    }
    if (view === 'chat') list.scrollTop = list.scrollHeight
    else if (view === 'thread')
      list.firstElementChild?.scrollIntoView({ block: 'nearest' })
  } else if (id === 'search') {
    search = d.query.trim()
    await navigate('explore')
  } else if (id === 'editProfile') {
    const oldEmail = me.email,
      oldDisplay = me.display
    me = (
      await api('profile', {
        ...d,
        showPhone: !!d.showPhone,
        showDob: !!d.showDob,
      })
    ).me
    if (me.email !== oldEmail || me.display !== oldDisplay) keys.updateLabel(me)
    close()
    toast('Profile saved')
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
  if (await extraAction(a, el)) return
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
    if (a === 'room') {
      room = id
      close()
    }
    if (a === 'nav' && dialog.open) close()
    if (a === 'thread') {
      focusPost = id
      history.replaceState(null, '', location.pathname + '#post-' + id)
    }
    if (a === 'reload') {
      if ($('#items') && ['home', 'chat'].includes(view)) return refresh()
      if (view === 'directory' || view === 'member') return navigate(view)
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
  } else if (a === 'menu') settings()
  else if (a === 'memberCard') {
    selected = directoryPeople.find((u) => u.id === el.dataset.user)
    if (selected) await navigate('member')
  } else if (a === 'person') {
    close()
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
    if ($('#composer [type=submit]').disabled) return
    attached = attached?.filter((_, i) => i !== +el.dataset.slot)
    if (!attached?.length) attached = null
    previewPhotos()
  } else if (['like', 'bookmark', 'repost'].includes(a)) {
    const on = !el.classList.contains('on'),
      item = rows.find((r) => r.id === id) || original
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
      else if (view === 'thread') await navigate('thread')
      else await refresh()
    }
  } else if (a === 'zoom') {
    if (el.classList.contains('failed'))
      await showPhoto(el.querySelector('img'))
    else await openAlbum(id, +el.dataset.slot)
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
    if (el.closest('article').querySelector('.album')) return openAlbum(id, 0)
    const article = el.closest('article'),
      img = article.querySelector('img[data-photo]'),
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
  } else if (a === 'editProfile') editProfile()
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
  else keys.clear()
}

// Profile photos are fetched in batches separately from text.
const faces = new Map(),
  pendingFaces = new Set()
let mentionTimer,
  alertTimer,
  alerts = [],
  birthdays = [],
  unreadCount = 0,
  seen = ''
function resetExtras() {
  clearInterval(alertTimer)
  clearTimeout(mentionTimer)
  faces.clear()
  pendingFaces.clear()
  alerts = []
  birthdays = []
  seen = ''
  unreadCount = 0
  quoted = original = null
  prevView = 'home'
}
function paintFaces() {
  const missing = new Set()
  for (const img of all('img[data-portrait]:not([src])')) {
    const key = img.dataset.portrait
    if (faces.has(key)) {
      img.src = faces.get(key)
      img.onload = () => img.classList.add('ready')
    } else if (!pendingFaces.has(key)) missing.add(key)
  }
  if (!missing.size) return
  const ids = [...missing].slice(0, 32),
    owner = me?.id
  ids.forEach((k) => pendingFaces.add(k))
  api('portraits', { ids })
    .then(({ photos }) => {
      if (me?.id !== owner) return
      for (const p of photos) faces.set(p.revision, p.photo)
      for (const key of ids)
        if (!faces.has(key))
          all('img[data-portrait="' + key + '"]').forEach((i) => i.remove())
      paintFaces()
      while (faces.size > 180) faces.delete(faces.keys().next().value)
    })
    .catch(() => {})
    .finally(() => ids.forEach((k) => pendingFaces.delete(k)))
}
let directorySearch = '',
  directoryPeople = [],
  directoryRequest = 0
async function directory(gen, term = '', more = false) {
  const request = ++directoryRequest,
    args = { search: term, offset: more ? directoryPeople.length : 0 }
  if (!more) {
    directorySearch = term
    directoryPeople = []
    $('#content').innerHTML =
      `<form class="row" id="directory"><span class="input">${ic('Search', 18)}<input aria-label="Find members" name="filter" maxlength="80" placeholder="Search by name or batch" value="${esc(term)}"></span><button type="submit" class="primary">Find</button></form><div id="directoryList"><div class="pending"></div></div><div class="center">${btn('nextMembers', '', 'More members', 'outline', 'hidden')}</div>`
  }
  const current = () => gen === generation && request === directoryRequest
  function paint(data) {
    if (!current()) return
    directoryPeople = more ? [...directoryPeople, ...data.people] : data.people
    $('#directoryList').innerHTML =
      directoryPeople
        .map(
          (u) =>
            `<button class="member person" data-act="memberCard" data-user="${u.id}">${avatar(u)}<div>${label(u)}<small>${esc(u.bio)}</small></div>${ic('ChevronRight', 18)}</button>`,
        )
        .join('') || empty('UsersRound', 'No members found')
    $('[data-act=nextMembers]').hidden = data.people.length < 100
    paintFaces()
  }
  const hit = !more && pages.peek('people', args)
  if (hit) paint(hit)
  try {
    paint(await pages.fetchPage('people', args))
  } catch (e) {
    if (current() && !hit) throw e
  }
}
async function memberCard(gen) {
  const user = selected
  function paint(u, pending) {
    const value = (v) => (pending ? '…' : esc(v || 'Not shared'))
    const date =
      u.dob &&
      new Date(u.dob + 'T00:00:00Z').toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      })
    $('#content').innerHTML =
      `<section class="profile memberCard">${u.portrait ? '<button class="portraitOpen" data-act="viewPortrait" aria-label="View profile photo">' + avatar(u) + '</button>' : avatar(u)}<h2>${esc(u.display)}</h2><dl><dt>Bio</dt><dd>${esc(u.bio || 'No bio yet')}</dd><dt>Phone number</dt><dd>${value(u.phone)}</dd><dt>Date of birth</dt><dd>${value(date)}</dd></dl></section>`
    paintFaces()
  }
  paint(user, true)
  const { member } = await api('memberCard', { id: user.id })
  if (gen !== generation) return
  if (!member)
    $('#content').innerHTML = empty('UserRound', 'Member unavailable')
  else paint(member, false)
}
function settings() {
  pop(
    'Settings',
    `<div class="settingList">${btn('editProfile', 'PenLine', 'Edit profile')}${btn('portrait', 'Camera', 'Profile photo')}${btn('security', 'Fingerprint', 'Security & passkeys')}${btn('notifications', 'Bell', 'Notifications')}${btn('theme', 'Moon', 'Change appearance')}${btn('install', 'Download', 'Install app')}${btn('logout', 'LogOut', 'Sign out', 'danger')}</div><small>XCoAE 1.3 Astra</small>`,
  )
}
function editProfile() {
  pop(
    'Edit profile',
    `<form id="editProfile">${field('Display name', 'display', 'text', me.display, 'required maxlength="48"')}<label>Bio<textarea name="bio" rows="2" maxlength="160">${esc(me.bio)}</textarea></label><small>Your sign-in email stays private. Choose what other signed-in members can see.</small>${field('Date of birth', 'dob', 'date', me.dob, me.dob ? 'required' : '')}${field('Phone', 'phone', 'tel', me.phone, 'maxlength="24"')}<label class="toggle">Show my phone number to members<input type="checkbox" name="showPhone" ${me.showPhone ? 'checked' : ''}></label><label class="toggle">Show my full date of birth to members<input type="checkbox" name="showDob" ${me.showDob ? 'checked' : ''}></label>${field('Sign-in email', 'email', 'email', me.email)}<div hidden id="confirmEmail">${pass('Confirm password for new email', 'current')}</div>${submit('Save profile')}</form>`,
  )
  const input = $('#editProfile [name=email]')
  const syncPassword = () => {
    const confirm = $('#confirmEmail input'),
      changed = input.value.trim().toLowerCase() !== me.email.toLowerCase()
    $('#confirmEmail').hidden = !changed
    confirm.required = changed
    confirm.disabled = !changed
    if (!changed) confirm.value = ''
  }
  input.oninput = input.onchange = syncPassword
  syncPassword()
}
const tokenPattern = /@([a-f0-9]{12}):([\p{L}\p{M}\p{N}_-]+)/gu
function rich(text) {
  return esc(text).replace(
    tokenPattern,
    (_, key, name) =>
      '<button class="tag" data-act="tag" data-tag="' +
      key +
      '">@' +
      name +
      '</button>',
  )
}
function encodeMentions(form, text) {
  return text.replace(
    /@([\p{L}\p{M}\p{N}_-]+)/gu,
    (word, name) => form.tags?.get(name) || word,
  )
}
function suggestNames(input) {
  clearTimeout(mentionTimer)
  const form = input.form,
    box = form.querySelector('#suggest'),
    end = input.selectionStart
  const match = input.value.slice(0, end).match(/(?:^|\s)@([^\s@]{0,48})$/u)
  box.innerHTML = ''
  if (!match) return
  const query = match[1]
  mentionTimer = setTimeout(async () => {
    try {
      const { people } = await api('people', { search: query })
      if (
        !input.isConnected ||
        end !== input.selectionStart ||
        !input.value.slice(0, end).endsWith('@' + query)
      )
        return
      form.matchesList = people.slice(0, 7)
      form.range = [end - query.length - 1, end]
      box.innerHTML =
        form.matchesList
          .map(
            (u, i) =>
              '<button type="button" class="person" data-act="pick" data-id="' +
              i +
              '">' +
              avatar(u) +
              '<div>' +
              label(u) +
              '</div></button>',
          )
          .join('') || '<small>No matching members</small>'
      paintFaces()
    } catch {
      box.textContent = 'Could not load members.'
    }
  }, 160)
}
function clearQuote() {
  quoted = null
  const box = $('#quoting')
  if (box) {
    box.hidden = true
    box.innerHTML = ''
  }
}
function logo(src) {
  $('.groupLogo').innerHTML = '<img alt="" src="' + esc(src) + '">'
}
async function pulse(gen) {
  if (chatPolling) return
  chatPolling = true
  try {
    const chat = view === 'chat',
      visible = rows.slice(0, 30),
      load = loadNumber
    const result = await api(chat ? 'pulse' : 'updates', {
      room,
      after: latestSeen,
      visible: visible.map((r) => r.id),
    })
    if (load !== loadNumber || gen !== generation || !$('#items')) return
    const changed = visible.some(
      (r) =>
        !(r.id in result.visible) ||
        (Date.parse(result.visible[r.id]) || 0) !== (Date.parse(r.edited) || 0),
    )
    if (changed) {
      const pos = $('#items').scrollTop
      const page = await api('list', query())
      if (load !== loadNumber || gen !== generation) return
      const last = page.rows.at(-1)?.id
      rows =
        page.rows.length === 30
          ? [...page.rows, ...rows.filter((r) => r.id < last)]
          : page.rows
      hasMore = page.rows.length === 30 && hasMore
      latestSeen = rows[0]?.id || 0
      pages.put('list', query(), { rows: rows.slice(0, 30) })
      draw()
      if (chat) $('#items').scrollTop = pos
      return
    }
    if (result.rows.length) latestSeen = result.rows[0].id
    if (chat)
      $('#typing').textContent = result.typing.length
        ? result.typing.join(', ') + ' typing…'
        : 'Group info · ' + info.total + ' alumni'
    const fresh = result.rows.filter(
      (r) => !rows.some((old) => old.id === r.id),
    )
    if (!fresh.length) return
    const list = $('#items'),
      follow = list.scrollHeight - list.scrollTop - list.clientHeight < 110
    rows = [...fresh, ...rows].sort((a, b) => b.id - a.id)
    pages.put('list', query(), { rows: rows.slice(0, 30) })
    list.querySelector('.empty')?.remove()
    if (!chat || fresh.at(-1).id < rows[fresh.length]?.id) {
      draw()
      if (chat && follow) list.scrollTop = list.scrollHeight
      return
    }
    list.insertAdjacentHTML(
      'beforeend',
      fresh
        .reverse()
        .map((r) => post(r, true))
        .join(''),
    )
    photos()
    paintFaces()
    if (follow) list.scrollTop = list.scrollHeight
    else toast('New messages below')
  } finally {
    chatPolling = false
  }
}
function photoForm(group) {
  const action = group ? 'logo' : 'portrait'
  pop(
    group ? 'Group logo' : 'Profile picture',
    `<form id="${action}"><label>Choose a JPEG, PNG or WebP photo<input type="file" name="photo" required accept="image/jpeg,image/webp,image/png"></label><img id="miniPreview" hidden alt="New photo">${submit('Save photo')}</form>${btn('removePhoto', 'Trash2', 'Remove photo', 'danger wide', 'data-kind="' + action + '"')}`,
  )
  const input = $('dialog [type=file]')
  input.onchange = async () => {
    const form = input.form,
      preview = $('#miniPreview'),
      file = input.files[0]
    form.photoData = null
    if (!file) return
    try {
      const data = await compressPhoto(file, true)
      if (input.files[0] !== file) return
      form.photoData = preview.src = data
      preview.hidden = false
    } catch (e) {
      input.value = ''
      preview.hidden = true
      preview.insertAdjacentHTML(
        'afterend',
        '<small>' + esc(e.message) + '</small>',
      )
    }
  }
}
async function changePhoto(action, photo) {
  const target = room,
    owner = me.id
  const result = await api(action, { photo, room: target })
  if (me?.id !== owner) return
  close()
  if (action === 'portrait') {
    me.portrait = result.portrait
    if (photo) faces.set(me.portrait, photo)
    await navigate('profile')
  } else {
    info.rooms.find((g) => g.id === target).hasLogo = !!photo
    await navigate('chat')
  }
  toast(photo ? 'Photo saved' : 'Photo removed')
}
async function extraSave(id, d, f) {
  if (id === 'directory') await directory(generation, d.filter.trim())
  else if (id === 'portrait' || id === 'logo') {
    if (!f.photoData) throw Error('Wait for the photo preview, then save.')
    await changePhoto(id, f.photoData)
  } else if (id === 'revise') {
    const item = rows.find((r) => r.id === +d.id) || original
    const update = await api('revise', {
      id: +d.id,
      body: encodeMentions(f, d.message),
    })
    close()
    if (item) {
      Object.assign(item, update)
      const list = $('#items'),
        position = list?.scrollTop
      if (item === original) paintThread(item)
      if (list) {
        draw()
        list.scrollTop = position
      }
    }
    toast('Changes saved')
  } else if (id === 'preferences') {
    const prefs = Object.fromEntries(
      Object.keys(labels).map((k) => [k, !!d[k]]),
    )
    me.preferences = (await api('preferences', prefs)).preferences
    close()
    toast('Notification settings saved')
    checkAlerts().catch(() => {})
  } else return false
  return true
}
async function extraAction(a, el) {
  const id = Number(el.dataset.id)
  if (a === 'viewPortrait') {
    const img = el.querySelector('img'),
      revision = img?.dataset.portrait
    if (!revision) throw Error('Photo unavailable.')
    const src =
      faces.get(revision) ||
      (await api('portraits', { ids: [revision] })).photos[0]?.photo
    if (!src) throw Error('Photo unavailable.')
    if (
      view === 'member' &&
      $('.portraitOpen img')?.dataset.portrait === revision
    )
      pop(
        'Profile photo',
        '<img class="full fullPortrait" alt="Profile photo" src="' +
          esc(src) +
          '">',
      )
  } else if (a === 'albumStep') await openAlbum(id, +el.dataset.slot)
  else if (a === 'portrait' || a === 'logo') photoForm(a === 'logo')
  else if (a === 'removePhoto') {
    if (confirm('Remove this picture?'))
      await changePhoto(el.dataset.kind, null)
  } else if (a === 'nextMembers')
    await directory(generation, directorySearch, true)
  else if (a === 'quote') {
    quoted = rows.find((r) => r.id === id)
    if (!quoted) return true
    $('#quoting').hidden = false
    $('#quoting').innerHTML =
      '<div><b>' +
      esc(quoted.display) +
      '</b>' +
      rich(quoted.body.slice(0, 100) || 'Photo') +
      '</div>' +
      ib('clearQuote', 'X', 'Cancel reply')
    $('#composer textarea').focus()
  } else if (a === 'clearQuote') clearQuote()
  else if (a === 'revise') {
    const item = rows.find((r) => r.id === id) || original,
      tags = new Map()
    const display = item.body.replace(tokenPattern, (word, key, name) => {
      tags.set(name, word)
      return '@' + name
    })
    pop(
      'Edit ' +
        (view === 'chat'
          ? 'message'
          : view === 'thread' && item !== original
            ? 'reply'
            : 'post'),
      `<form id="revise"><input type="hidden" name="id" value="${id}"><textarea name="message" aria-label="Text" rows="5" maxlength="${view === 'chat' ? 1000 : 2000}">${esc(display)}</textarea><div id="suggest"></div>${submit('Save changes')}</form>`,
    )
    $('#revise').tags = tags
  } else if (a === 'mention') {
    const input = $('#composer textarea')
    input.setRangeText(
      (input.selectionStart ? ' ' : '') + '@',
      input.selectionStart,
      input.selectionEnd,
      'end',
    )
    input.focus()
    suggestNames(input)
  } else if (a === 'pick') {
    const f = el.form,
      input = f.querySelector('textarea'),
      u = f.matchesList[id],
      key = u.id.replaceAll('-', '').slice(0, 12)
    let name =
      u.display.trim().replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '_') || 'member'
    f.tags ??= new Map()
    if (f.tags.has(name) && !f.tags.get(name).startsWith('@' + key + ':'))
      name += '_' + key.slice(-5)
    f.tags.set(name, '@' + key + ':' + name)
    input.setRangeText('@' + name + ' ', ...f.range, 'end')
    f.querySelector('#suggest').innerHTML = ''
    input.focus()
  } else if (a === 'tag') {
    const { person: target } = await api('tag', { tag: el.dataset.tag })
    if (!target) throw Error('Member unavailable.')
    selected = target
    close()
    await navigate(target.id === me.id ? 'profile' : 'person')
  } else if (a === 'rooms') {
    pop(
      'Group chats',
      info.rooms
        .map((r) =>
          btn(
            'room',
            'MessageCircle',
            esc(r.name),
            'wide',
            'data-id="' + r.id + '"',
          ),
        )
        .join(''),
    )
  } else if (a === 'group') {
    const group = info.rooms.find((g) => g.id === room)
    pop(
      esc(group.name),
      '<p>This conversation is open to everyone in the alumni network.</p>' +
        btn(
          'nav',
          'UsersRound',
          'View members',
          'wide',
          'data-view="directory"',
        ) +
        btn('notifications', 'Bell', 'Notification settings', 'wide') +
        (staff ? btn('logo', 'Camera', 'Change group logo', 'wide') : ''),
    )
  } else if (a === 'notifications') await notificationSettings()
  else if (a === 'enablePush') await enablePush()
  else if (a === 'allowAlerts') await enablePush(true)
  else if (a === 'disablePush') {
    await api('subscribe', { device: null })
    try {
      localStorage.removeItem('push-13-' + me.id)
    } catch {}
    await notificationSettings()
  } else return false
  return true
}

const labels = {
  posts: 'Posts & replies',
  groups: 'Group messages',
  mentions: 'Mentions',
  security: 'Security activity',
  birthdays: 'Birthday reminders',
  shareBirthday: 'Announce my birthday to members',
}
let deviceStatus
function unread() {
  const bell = $('.top .bell')
  if (bell) {
    bell.classList.toggle('new', !!unreadCount)
    bell.ariaLabel = unreadCount ? 'Notifications, unread' : 'Notifications'
  }
}
function markRead() {
  unreadCount = 0
  unread()
  seen = JSON.stringify([
    alerts[0]?.created,
    birthdays.map((u) => u.id),
    new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }),
  ])
  try {
    localStorage.setItem('read-' + me.id, seen)
  } catch {}
}
async function checkAlerts() {
  const owner = me
  if (!owner || owner.temporary) return
  const data = await api('alerts')
  if (me !== owner) return
  alerts = data.events
  birthdays = data.birthdays
  const today = new Date().toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
  })
  const state = JSON.stringify([
    alerts[0]?.created,
    birthdays.map((u) => u.id),
    today,
  ])
  unreadCount = (alerts.length || birthdays.length) && seen !== state
  unread()
  if (birthdays.length && unreadCount && view !== 'alerts') {
    const key = 'birthday-' + owner.id
    try {
      if (localStorage.getItem(key) !== today) {
        localStorage.setItem(key, today)
        toast(
          'Birthday today · ' +
            birthdays
              .map((u) => u.display)
              .join(', ')
              .slice(0, 80),
        )
      }
    } catch {}
  }
}
async function inbox(gen) {
  await checkAlerts()
  if (gen !== generation) return
  markRead()
  $('#content').innerHTML =
    '<div class="between section"><h3>Activity</h3>' +
    ib('notifications', 'Settings', 'Notification settings') +
    '</div>' +
    (birthdays.length
      ? '<div class="birthdays"><h3>' +
        ic('Cake') +
        ' Birthdays today</h3>' +
        birthdays.map(person).join('') +
        '</div>'
      : '') +
    (alerts
      .map((x) => {
        const what = {
          posts: 'shared a post',
          groups: 'sent a message in ' + x.detail,
          mentions: 'mentioned you',
          reply: 'replied to your post',
          security: x.detail,
        }[x.kind]
        const attr = x.room
          ? 'data-act="room" data-id="' + x.room + '"'
          : x.root
            ? 'data-act="thread" data-id="' + x.root + '"'
            : 'data-act="security"'
        return (
          '<button class="event" ' +
          attr +
          '>' +
          ic(
            x.kind === 'security'
              ? 'ShieldCheck'
              : x.room
                ? 'MessageCircle'
                : 'Bell',
          ) +
          '<span><strong>' +
          esc(x.display) +
          '</strong> · ' +
          esc(what) +
          '</span><small>' +
          when(x.created) +
          '</small></button>'
        )
      })
      .join('') ||
      (!birthdays.length ? empty('Bell', 'You’re up to date') : ''))
  paintFaces()
}
async function notificationSettings() {
  const gen = generation
  deviceStatus = await api('device')
  if (!pushSupported() || Notification.permission !== 'granted')
    deviceStatus.enabled = false
  if (gen !== generation) return
  pop(
    'Notifications',
    `<form id="preferences">${Object.entries(labels)
      .map(
        ([k, v]) =>
          '<label class="toggle">' +
          v +
          '<input type="checkbox" name="' +
          k +
          '" ' +
          (me.preferences[k] ? 'checked' : '') +
          '></label>',
      )
      .join(
        '',
      )}<small>Birthday announcements show your name on the day, using India time. Announcements never include your birth year.</small>${submit('Save preferences')}</form><h3 class="device">On this device</h3>${deviceStatus.enabled ? btn('disablePush', 'Bell', 'Disable device alerts', 'wide') : deviceStatus.key && pushSupported() ? (Notification.permission === 'denied' ? '<p>Notifications are blocked. In Chrome, open Site settings and allow Notifications for this site. Check Android app permissions too.</p>' : btn('enablePush', 'Bell', 'Allow device notifications', 'outline wide')) : '<p>In-app alerts are available. Device alerts need Web Push setup and a supported browser.</p>'}`,
  )
}
function pushSupported() {
  return (
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}
async function enablePush(fromOffer = false) {
  const owner = me?.id
  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission()
  if (permission !== 'granted')
    throw Error(
      'Device notifications are off. You can change this in your browser settings.',
    )
  if (fromOffer && fromOffer !== 'renew') deviceStatus = await api('device')
  if (!deviceStatus?.key)
    throw Error('Notifications are unavailable right now. Try again later.')
  if (owner !== me?.id) return
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) =>
      setTimeout(() => reject(Error('Reopen the app to finish setup.')), 9000),
    ),
  ])
  const key = Uint8Array.from(
    atob(deviceStatus.key.replace(/-/g, '+').replace(/_/g, '/') + '='),
    (c) => c.charCodeAt(0),
  )
  let sub = await reg.pushManager.getSubscription()
  if (
    sub &&
    String(new Uint8Array(sub.options.applicationServerKey)) !== String(key)
  ) {
    await sub.unsubscribe()
    sub = null
  }
  sub ??= await reg.pushManager.subscribe({
    applicationServerKey: key,
    userVisibleOnly: true,
  })
  if (owner !== me?.id) return
  await api('subscribe', { device: sub.toJSON() })
  try {
    localStorage.setItem('push-13-' + me.id, 'on')
  } catch {}
  if (fromOffer === 'renew') return
  toast('Device notifications enabled')
  await notificationSettings()
}
async function offerNotifications() {
  if (
    !me ||
    me.temporary ||
    !pushSupported() ||
    Notification.permission === 'denied'
  )
    return
  const owner = me,
    k = 'asked-13-' + (staff ? 'staff-' : 'alumni-') + owner.id
  try {
    if (
      Notification.permission === 'granted' &&
      localStorage.getItem('push-13-' + owner.id) === 'on'
    ) {
      const status = await api('device')
      if (!status.enabled && me === owner && status.key) {
        deviceStatus = status
        await enablePush('renew')
      }
      return
    }
    if (
      localStorage.getItem(k) ||
      dialog.open ||
      !$('.layout') ||
      document.hidden
    )
      return
    localStorage.setItem(k, 'yes')
    pop(
      'Allow notifications?',
      '<p>Receive posts, replies, Atti messages and birthday reminders even when XCoAE is closed. Change categories anytime in Settings.</p>' +
        btn('allowAlerts', 'Bell', 'Allow notifications', 'primary wide') +
        btn('close', '', 'Maybe later', 'wide'),
    )
  } catch {}
}
function startExtras() {
  clearInterval(alertTimer)
  try {
    seen = localStorage.getItem('read-' + me.id) || ''
  } catch {}
  const owner = me
  setTimeout(() => {
    if (owner === me && view !== 'alerts') checkAlerts().catch(() => {})
  }, 2400)
  alertTimer = setInterval(() => {
    if (!document.hidden && me && !dialog.open && view !== 'alerts')
      checkAlerts().catch(() => {})
  }, 60000)
  if (
    matchMedia('(display-mode: standalone)').matches ||
    navigator.standalone ||
    installedHere ||
    /Android/i.test(navigator.userAgent)
  )
    setTimeout(() => {
      if (me === owner) offerNotifications()
    }, 850)
}
let installedHere = false
window.addEventListener('appinstalled', () => {
  installedHere = true
  offerNotifications()
})
window.addEventListener('keydown', (e) => {
  if (
    e.key === 'F5' ||
    ((e.ctrlKey || e.metaKey) && ['r', 'R', '+', '=', '-', '0'].includes(e.key))
  )
    e.preventDefault()
})
window.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey) e.preventDefault()
  },
  { passive: false },
)
window.addEventListener('gesturestart', (e) => e.preventDefault(), {
  passive: false,
})
window.addEventListener('beforeunload', (e) => {
  if (attached || $('#composer textarea')?.value.trim() || $('#revise')) {
    e.preventDefault()
    e.returnValue = true
  }
})
