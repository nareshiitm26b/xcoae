import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import api from '../netlify/functions/api.mjs'
import { provision } from '../lib/seed.mjs'
import { rand } from '../lib/security.mjs'
import { extname } from 'node:path'
export async function fixture(migrate = true) {
  const db = new PGlite()
  await db.exec(await readFile('schema.sql', 'utf8'))
  if (migrate) await db.exec(await readFile('migrations/1.2.sql', 'utf8'))
  if (migrate) await db.exec(await readFile('migrations/1.3.sql', 'utf8'))
  const client = {
    query: async (s, v) => {
      try {
        return (await db.query(s, v)).rows
      } catch (e) {
        console.error('Database', e.message)
        throw e
      }
    },
  }
  const email = 'admin@example.test',
    password = rand(18)
  await provision(client, email, password)
  await db.query("update members set setup='legacy' where admin")
  const calls = []
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, process.env.PORTAL_ORIGIN)
      if (url.pathname === '/.netlify/functions/api') {
        let body = ''
        for await (const chunk of req) body += chunk
        const { action } = JSON.parse(body)
        calls.push(action)
        const result = await api(
          new Request(url, { method: req.method, headers: req.headers, body }),
          { db: client, ip: 'localhost' },
        )
        const data = await result.text()
        if (!result.ok)
          console.info(action, result.status, JSON.parse(data).error)
        res.writeHead(result.status, Object.fromEntries(result.headers))
        res.end(data)
        return
      }
      let path = url.pathname
      if (path.endsWith('/')) path += 'index.html'
      if (!/^\/(admin\/)?[\w.-]+$/.test(path)) throw Error()
      const file = await readFile('public' + path)
      res.writeHead(200, {
        'Content-Type':
          {
            '.html': 'text/html',
            '.js': 'application/javascript',
            '.css': 'text/css',
            '.webp': 'image/webp',
            '.png': 'image/png',
            '.woff2': 'font/woff2',
            '.webmanifest': 'application/manifest+json',
          }[extname(path)] || 'text/plain',
      })
      res.end(file)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://localhost:' + server.address().port
  process.env.PORTAL_ORIGIN = origin
  return {
    db,
    client,
    email,
    password,
    origin,
    calls,
    close: async () => {
      server.close()
      await db.close()
    },
  }
}
