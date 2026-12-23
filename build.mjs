import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { writeFile, readFile } from 'node:fs/promises'
await build({
  entryPoints: ['app.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  outfile: 'public/app.js',
})
const version = createHash('sha256')
  .update(await readFile('public/app.js'))
  .digest('hex')
  .slice(0, 12)
for (const staff of [false, true])
  await writeFile(
    'public/' + (staff ? 'admin/' : '') + 'index.html',
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#ffffff"><title>CoAE X · ${staff ? 'Administration' : 'Alumni network'}</title>
<link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/icon-192.png">
${staff ? '' : '<link rel="manifest" href="/manifest.webmanifest">'}
<link rel="stylesheet" href="/style.css"><script type="module" src="/app.js?v=${version}"></script></head>
<body ${staff ? 'data-staff' : ''}><main id="root"><div class="loading"><img src="/icon-192.png" width="70" alt="CoAE X"></div></main>
<dialog></dialog><div id="toast" role="status"></div><noscript>Enable JavaScript to use CoAE X.</noscript></body></html>`,
  )
