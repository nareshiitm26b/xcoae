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
  .update(await readFile('public/style.css'))
  .digest('hex')
  .slice(0, 12)
for (const staff of [false, true])
  await writeFile(
    'public/' + (staff ? 'admin/' : '') + 'index.html',
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#ffffff"><title>XCoAE · ${staff ? 'Administration' : 'Alumni network'}</title>
<link rel="preload" as="font" type="font/woff2" href="/inter.woff2" crossorigin><link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/icon-192.png">
${staff ? '' : '<link rel="manifest" href="/manifest.webmanifest">'}
<link rel="stylesheet" href="/style.css?v=${version}"><script type="module" src="/app.js?v=${version}"></script></head>
<body ${staff ? 'data-staff' : ''}><main id="root"><div class="loading" role="status"><img src="/icon-192.png" width="134" alt=""><strong>Creating XCoAE…</strong><progress aria-label="Loading"></progress></div></main>
<dialog></dialog><div id="toast" role="status"></div><noscript>Enable JavaScript to use XCoAE.</noscript></body></html>`,
  )

// Bind the API to Netlify's build-time preview URL, never to request headers.
// Do not write any environment secret into build artifacts.
if (process.env.NETLIFY === 'true') {
  const context = process.env.CONTEXT
  const origin =
    context === 'deploy-preview'
      ? new URL(process.env.DEPLOY_PRIME_URL).origin
      : null
  if (
    !context ||
    (origin &&
      !/^https:\/\/deploy-preview-\d+--xcoae\.netlify\.app$/.test(origin))
  )
    throw new Error('Preview address unavailable or unexpected.')
  await writeFile(
    'lib/release.mjs',
    'export const deployment = ' + JSON.stringify({ context, origin }) + '\n',
  )
}
