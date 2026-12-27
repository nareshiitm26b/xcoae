import { maintain } from './lib/maintenance.mjs'
import api from './netlify/functions/api.mjs'
import pg from 'pg'
import { parseTriggerDelivery } from '@neon/functions/triggers'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 6,
  idleTimeoutMillis: 15000,
  connectionTimeoutMillis: 8000,
})
pool.on('error', () => console.error('Postgres connection interrupted'))
const db = { query: async (q, v) => (await pool.query(q, v)).rows }
const types = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.css': 'text/css',
  '.js': 'text/javascript',
}
const allowed = new Set([
  '/index.html',
  '/admin/index.html',
  '/manifest.webmanifest',
  '/style.css',
  '/app.js',
  '/sw.js',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',

  '/inter.woff2',
  '/Inter-license.txt',
  '/badge-96.png',
])
export default {
  async fetch(request) {
    let path = new URL(request.url).pathname
    if (path === '/.netlify/functions/api') {
      const ip = (request.headers.get('x-forwarded-for') || 'unknown')
        .split(',')
        .pop()
        .trim()
      return api(request, { db, ip })
    }
    if (path === '/cleanup' && request.method === 'POST') {
      const verified = await parseTriggerDelivery(request)
      if (!verified.ok) return new Response(null, { status: 403 })
      await maintain(db)
      return new Response(null, { status: 204 })
    }
    if (path === '/') path = '/index.html'
    if (path === '/admin' || path === '/admin/') path = '/admin/index.html'
    if (!allowed.has(path) || !['GET', 'HEAD'].includes(request.method))
      return new Response('Not found', { status: 404 })
    const ext = extname(path)
    const headers = {
      'Content-Type': types[ext],
      'Cache-Control': ['.png', '.webp', '.woff2'].includes(ext)
        ? 'public, max-age=86400'
        : 'no-cache',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy':
        "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' blob: data:; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'",
    }
    return new Response(
      request.method === 'HEAD'
        ? null
        : readFileSync(new URL('./public' + path, import.meta.url)),
      { headers },
    )
  },
}
