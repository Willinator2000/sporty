import { handleApi } from './api.js'
import { handleAccount } from './accounts.js'

const headers = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://tile.openstreetmap.org; media-src 'self' blob:; connect-src 'self'",
}

function responseWithHeaders(response, community = false) {
  const merged = new Headers(response.headers)
  for (const [key, value] of Object.entries(headers)) merged.set(key, value)
  if (community) merged.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  return new Response(response.body, { status: response.status, headers: merged })
}

function staticAsset(asset, request, immutable) {
  const responseHeaders = {
    'Content-Type': asset.type,
    'Content-Length': String(asset.size),
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  }
  const media = asset.type.startsWith('video/')
  if (media) responseHeaders['Accept-Ranges'] = 'bytes'
  if (request.method === 'HEAD') return new Response(null, { headers: responseHeaders })

  const bytes = Uint8Array.from(atob(asset.body), (character) => character.charCodeAt(0))
  const range = media && request.headers.get('Range')
  if (!range) return new Response(bytes, { headers: responseHeaders })

  const match = /^bytes=(\d*)-(\d*)$/.exec(range)
  if (match && (match[1] || match[2])) {
    const start = match[1] ? Number(match[1]) : Math.max(0, asset.size - Number(match[2]))
    const end = match[1] && match[2] ? Math.min(Number(match[2]), asset.size - 1) : asset.size - 1
    if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end) {
      responseHeaders['Content-Length'] = String(end - start + 1)
      responseHeaders['Content-Range'] = `bytes ${start}-${end}/${asset.size}`
      return new Response(bytes.subarray(start, end + 1), { status: 206, headers: responseHeaders })
    }
  }
  delete responseHeaders['Content-Length']
  responseHeaders['Content-Range'] = `bytes */${asset.size}`
  return new Response(null, { status: 416, headers: responseHeaders })
}

export function createWorker(assets) {
  return {
    async fetch(request, env) {
      const { pathname } = new URL(request.url)
      if (pathname === '/api/account' || pathname.startsWith('/api/account/')) {
        return responseWithHeaders(await handleAccount(request, env))
      }
      if (pathname.startsWith('/api/')) return responseWithHeaders(await handleApi(request, env))

      const isRead = request.method === 'GET' || request.method === 'HEAD'
      if (!isRead) return responseWithHeaders(new Response('Methode nicht erlaubt.', { status: 405, headers: { Allow: 'GET, HEAD' } }))

      if (pathname === '/' || pathname === '/index.html') {
        return responseWithHeaders(staticAsset(assets['/community/index.html'], request, false), true)
      }
      if (/^\/mitspielen\/?$/.test(pathname) || /^\/(?:r|g)\/[a-zA-Z0-9_-]+\/?$/.test(pathname)) {
        const response = staticAsset(assets['/index.html'], request, false)
        response.headers.set('X-Robots-Tag', 'noindex, nofollow')
        return responseWithHeaders(response)
      }

      const key = pathname.startsWith('/images/') ? '/community' + pathname : pathname
      const asset = Object.hasOwn(assets, key) ? assets[key] : undefined
      if (asset) return responseWithHeaders(
        staticAsset(asset, request, /^\/(?:community\/)?assets\//.test(key)),
        key.startsWith('/community/'),
      )
      return responseWithHeaders(new Response('Diese Sporty-Seite gibt es nicht.', { status: 404 }))
    },
  }
}
