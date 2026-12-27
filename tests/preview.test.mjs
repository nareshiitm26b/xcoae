import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { previewConnection } from '../lib/preview.mjs'
import expire from '../netlify/functions/expire.mjs'
test('preview uses the dedicated database and rejects other endpoints', () => {
  const pin = createHash('sha256').update('ep-example').digest('hex')
  for (const host of ['ep-example', 'ep-example-pooler']) {
    const result = new URL(
      previewConnection(
        'postgres://' + host + '.example.neon.tech/neondb?sslmode=require',
        pin,
      ),
    )
    assert.equal(result.pathname, '/xcoae_12_preview')
    assert.equal(result.search, '?sslmode=require')
  }
  for (const endpoint of [
    'ep-mismatch.example.neon.tech',
    'ep-example.example.invalid',
    'ep-example.example.neon.tech/db?host=other',
  ]) {
    assert.throws(() => previewConnection('postgres://' + endpoint, pin))
  }
})
test('scheduled cleanup is inactive on local or preview builds', async () => {
  assert.equal((await expire()).status, 204)
})
