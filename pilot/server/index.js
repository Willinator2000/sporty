import { handleApi } from './api.js'

const headers = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'",
}

function responseWithHeaders(response) {
  const merged = new Headers(response.headers)
  for (const [key, value] of Object.entries(headers)) merged.set(key, value)
  return new Response(response.body, { status: response.status, headers: merged })
}

function staticAsset(asset, method, immutable) {
  const body = method === 'HEAD' ? null : Uint8Array.from(atob(asset.body), (character) => character.charCodeAt(0))
  return new Response(body, {
    headers: {
      'Content-Type': asset.type,
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    },
  })
}

export function createWorker(assets) {
  return {
    async fetch(request, env) {
      const { pathname } = new URL(request.url)
      if (pathname.startsWith('/api/')) return responseWithHeaders(await handleApi(request, env))

      const isRead = request.method === 'GET' || request.method === 'HEAD'
      if (!isRead) return responseWithHeaders(new Response('Methode nicht erlaubt.', { status: 405, headers: { Allow: 'GET, HEAD' } }))
      const asset = Object.hasOwn(assets, pathname) ? assets[pathname] : undefined
      if (asset) return responseWithHeaders(staticAsset(asset, request.method, pathname.startsWith('/assets/')))

      if (pathname === '/' || /^\/(?:r|g)\/[a-zA-Z0-9_-]+\/?$/.test(pathname)) {
        const response = staticAsset(assets['/index.html'], request.method, false)
        if (pathname !== '/') response.headers.set('X-Robots-Tag', 'noindex, nofollow')
        return responseWithHeaders(response)
      }
      return responseWithHeaders(new Response('Diese Sporty-Seite gibt es nicht.', { status: 404 }))
    },
  }
}
