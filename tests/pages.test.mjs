import test from 'node:test'
import assert from 'node:assert/strict'
import { pageStore } from '../lib/pages.js'

const post = (id) => ({
  id,
  body: 'draft',
  author: 'a',
  replies: 0,
  mine: [],
  likes: 0,
  expires: new Date(Date.now() + 60000).toISOString(),
})

test('pages coalesce reads and discard late results on sign-out', async () => {
  let finish,
    calls = 0
  const pages = pageStore(() => {
    calls++
    return new Promise((r) => {
      finish = r
    })
  })
  const first = pages.fetchPage('list', {})
  const second = pages.fetchPage('list', {})
  assert.equal(calls, 1)
  pages.clear()
  finish({ rows: [post(1)] })
  await Promise.all([first, second])
  assert.equal(pages.peek('list', {}), undefined)
})
test('recent tabs isolate chats, replies, and feeds and reflect confirmed changes', () => {
  const pages = pageStore()
  const home = {},
    profile = { author: 'a' },
    room = { room: 1 },
    thread = { parent: 1, thread: true }
  for (const args of [home, profile])
    pages.put('list', args, { rows: [post(1)] })
  pages.put('list', room, { rows: [] })
  pages.put('list', thread, { rows: [], original: post(1) })
  pages.changed('write', room, post(2))
  pages.changed('write', { parent: 1 }, post(3))
  pages.changed('write', home, post(4))
  pages.changed('react', { id: 4, kind: 'like', on: true })
  pages.changed('revise', { id: 4 }, { body: 'edited' })
  for (const args of [home, profile]) {
    const rows = pages.peek('list', args).rows
    assert.deepEqual(
      rows.map((r) => r.id),
      [4, 1],
    )
    assert.equal(rows[0].likes, 1)
    assert.equal(rows[0].body, 'edited')
    assert.equal(rows[1].replies, 1)
  }
  assert.deepEqual(
    pages.peek('list', room).rows.map((r) => r.id),
    [2],
  )
  assert.deepEqual(
    pages.peek('list', thread).rows.map((r) => r.id),
    [3],
  )
  pages.changed('remove', { id: 1 })
  assert.equal(pages.peek('list', thread), undefined)
  assert.equal(pages.peek('list', home), undefined)
})
test('expired posts are never replayed on a return visit', () => {
  const pages = pageStore()
  const expired = { ...post(1), expires: new Date(0).toISOString() }
  pages.put('list', {}, { rows: [expired] })
  pages.put('list', { parent: 1 }, { original: expired, rows: [] })
  assert.equal(pages.peek('list', {}).rows.length, 0)
  assert.equal(pages.peek('list', { parent: 1 }), undefined)
})
