import { fixture } from './local.mjs'
import { chromium } from 'playwright-core'
import { digest, rand } from '../lib/security.mjs'
console.log('fixture')
const f = await fixture()
console.log('launch')
const c = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--disable-gpu'],
})
console.log('started')
try {
  const tok = rand()
  await f.db.exec(
    "insert into members(email,display,legal_name,pw,temporary) values ('test@example.test','Demo','Demo','x',false);insert into content(author,body,expires) select id,'sample '||i,now()+interval '2 days' from members cross join generate_series(1,20) i where admin;",
  )
  await f.db.query(
    'insert into sessions(token,member,version) select $1,id,version from members where not admin',
    [digest(tok)],
  )
  let n = 0
  const orig = f.client.query
  f.client.query = async (...args) => {
    n++
    await new Promise((r) => setTimeout(r, 60))
    return orig(...args)
  }
  console.log('page')
  const p = await c.newPage({ viewport: { width: 390, height: 810 } })
  p.on('requestfailed', (r) => console.log(r.failure()))
  p.on('pageerror', (e) => console.log(e.message))
  p.setDefaultTimeout(6000)
  await p
    .context()
    .addCookies([
      {
        name: '__Host-coae',
        url: 'https://localhost/',
        secure: true,
        value: tok,
      },
    ])
  for (let i = 0; i < 4; i++) {
    for (const type of ['load', 'write', 'second']) {
      f.calls.length = n = 0
      if (type !== 'load')
        await p.fill('#composer textarea', 'Post ' + i + type)
      const start = performance.now()
      if (type === 'load') await p.goto(f.origin)
      else await p.click('#composer [type=submit]')
      await p.waitForFunction(
        (t) =>
          document.querySelector('#items article .body')?.textContent === t,
        type === 'load'
          ? i
            ? 'Post ' + (i - 1) + 'second'
            : 'sample 20'
          : 'Post ' + i + type,
      )
      console.log(
        i,
        type,
        Math.round(performance.now() - start),
        n,
        ...f.calls,
        await p.evaluate(
          (n) =>
            performance
              .getEntriesByType('resource')
              .filter((x) => x.name.endsWith('/api'))
              .slice(-n)
              .map((x) => [
                Math.round(x.responseStart - x.requestStart),
                x.encodedBodySize,
              ]),
          f.calls.length,
        ),
      )
    }
  }
} finally {
  await f.close()
  await c.close()
}
