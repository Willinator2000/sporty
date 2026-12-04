import { readdir, readFile, writeFile, mkdir, copyFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build as buildWorker } from 'esbuild'
import { build as buildClient } from 'vite'

const pilot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const project = path.dirname(pilot)
const forSites = process.argv.includes('--sites')
const dist = forSites ? path.join(project, 'dist') : path.join(pilot, 'dist')
const client = path.join(dist, 'client')
const community = path.join(dist, 'community')
const server = path.join(dist, 'server')

if (forSites) {
  // Keep the Worker-only archive independent of a prior standalone Vite build.
  await rm(dist, { recursive: true, force: true })
}

await buildClient({ root: pilot, configFile: false, envDir: false, build: { outDir: client, emptyOutDir: true } })
await buildClient({
  root: project,
  configFile: false,
  envDir: false,
  base: '/community/',
  define: {
    'import.meta.env.VITE_SPORTY_ROUNDS_PATH': JSON.stringify('/mitspielen'),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(''),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(''),
  },
  build: { outDir: community, emptyOutDir: true },
})
const appIndex = path.join(community, 'index.html')
const appHtml = await readFile(appIndex, 'utf8')
await writeFile(appIndex, appHtml.replace('</head>', [
  '<link rel="manifest" href="/manifest.webmanifest" />',
  '<link rel="apple-touch-icon" href="/app-icon-192.png" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="robots" content="noindex, nofollow" />',
  '</head>',
].join('\n    ')))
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
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
}

const assets = {}
for (const [directory, prefix] of [[client, ''], [community, '/community']]) {
  for (const entry of (await readdir(directory, { recursive: true, withFileTypes: true })).filter((file) => file.isFile())) {
    const absolute = path.join(entry.parentPath, entry.name)
    const relative = prefix + '/' + path.relative(directory, absolute).split(path.sep).join('/')
    const type = mimeTypes[path.extname(entry.name)]
    if (!type) throw new Error(`Unsupported Sporty asset type for ${relative}`)
    const content = await readFile(absolute)
    assets[relative] = { type, size: content.length, body: content.toString('base64') }
  }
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

if (forSites) {
  // Sites serves dist/client/index.html ahead of the Worker at the root URL.
  // The Worker already contains both frontends and controls their routes.
  await Promise.all([client, community].map((directory) => rm(directory, { recursive: true, force: true })))
}

console.log('Sporty worker ready with ' + Object.keys(assets).length + ' browser assets.')
