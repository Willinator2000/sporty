import { readdir, readFile, mkdir, copyFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build as buildWorker } from 'esbuild'
import { build as buildClient } from 'vite'

const pilot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const project = path.dirname(pilot)
const dist = process.argv.includes('--sites') ? path.join(project, 'dist') : path.join(pilot, 'dist')
const client = path.join(dist, 'client')
const server = path.join(dist, 'server')

await buildClient({ root: pilot, configFile: false, build: { outDir: client, emptyOutDir: true } })
await Promise.all([
  copyFile(path.join(project, 'public/images/sporty-icon.png'), path.join(client, 'app-icon-512.png')),
  copyFile(path.join(project, 'public/images/tennis-hero.webp'), path.join(client, 'sporty-tennis.webp')),
  copyFile(path.join(project, 'public/images/bjj-hero.webp'), path.join(client, 'sporty-bjj.webp')),
])

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
}

const assets = {}
for (const name of (await readdir(client, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())) {
  const absolute = path.join(name.parentPath, name.name)
  const relative = '/' + path.relative(client, absolute).split(path.sep).join('/')
  const type = mimeTypes[path.extname(name.name)]
  if (!type) throw new Error(`Unsupported Sporty asset type for ${relative}`)
  assets[relative] = { type, body: (await readFile(absolute)).toString('base64') }
}

await mkdir(server, { recursive: true })
await buildWorker({
  stdin: {
    contents: `import { createWorker } from './index.js'; export default createWorker(${JSON.stringify(assets)});`,
    resolveDir: path.join(pilot, 'server'),
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  outfile: path.join(server, 'index.js'),
})
console.log('Sporty worker ready with ' + Object.keys(assets).length + ' browser assets.')
