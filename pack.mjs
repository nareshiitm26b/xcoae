import './build.mjs'
import { build } from 'esbuild'
import { cp, mkdir } from 'node:fs/promises'
await mkdir('dist', { recursive: true })
await cp('public', 'dist/public', { recursive: true })
await build({
  entryPoints: ['neon.mjs'],
  platform: 'node',
  target: 'node24',
  format: 'esm',
  minify: true,
  bundle: true,
  external: ['pg-native'],
  banner: {
    js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);",
  },
  outfile: 'dist/index.mjs',
})
