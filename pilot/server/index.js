import { handleApi } from './api.js'
import { handleAccount } from './accounts.js'
import { handlePreviewAccess, hasPreviewAccess, previewAccessRedirect } from './previewAccess.js'

const headers = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://tile.openstreetmap.org; media-src 'self' blob:; connect-src 'self'",
}

const communityEntryParams = ['anmeldung', 'post', 'profil', 'rundensport', 'admin']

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

const APPLE_TEAM_ID_RE = /^[A-Z0-9]{10}$/
const APPLE_IOS_BUNDLE_ID = 'de.sporty-app.ios'

function appleAppSiteAssociation(request, env) {
  const teamId = typeof env?.SPORTY_APPLE_TEAM_ID === 'string' ? env.SPORTY_APPLE_TEAM_ID.trim().toUpperCase() : ''
  if (!APPLE_TEAM_ID_RE.test(teamId)) {
    return new Response('Apple App Site Association ist noch nicht konfiguriert.', { status: 404 })
  }
  const body = JSON.stringify({
    applinks: {
      details: [
        {
          appIDs: [`${teamId}.${APPLE_IOS_BUNDLE_ID}`],
          components: [
            { '/': '/r/*', comment: 'Sporty round invitation links' },
          ],
        },
      ],
    },
  })
  const responseHeaders = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=3600',
  }
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers: responseHeaders })
  return new Response(body, { status: 200, headers: responseHeaders })
}

export function createWorker(assets) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url)
      const { pathname } = url
      if (env.SPORTY_AUTH_CUSTOM_ORIGIN && url.hostname === 'www.' + new URL(env.SPORTY_AUTH_CUSTOM_ORIGIN).hostname) {
        const canonical = new URL(env.SPORTY_AUTH_CUSTOM_ORIGIN)
        canonical.pathname = pathname
        canonical.search = url.search
        return new Response(null, { status: 308, headers: { Location: canonical.href } })
      }
      if (pathname === '/api/account' || pathname.startsWith('/api/account/')) {
        return responseWithHeaders(await handleAccount(request, env))
      }
      if (pathname.startsWith('/api/')) return responseWithHeaders(await handleApi(request, env))
      if (pathname === '/dev-access') {
        return responseWithHeaders(await handlePreviewAccess(request, env, url), true)
      }

      const isRead = request.method === 'GET' || request.method === 'HEAD'
      if (!isRead) return responseWithHeaders(new Response('Methode nicht erlaubt.', { status: 405, headers: { Allow: 'GET, HEAD' } }))
      if (pathname === '/.well-known/apple-app-site-association' || pathname === '/apple-app-site-association') {
        return responseWithHeaders(appleAppSiteAssociation(request, env))
      }

      const previewProtected = Boolean(env.SPORTY_AUTH_CUSTOM_ORIGIN)
      const isPublicLanding = pathname === '/' && previewProtected
      if (isPublicLanding && communityEntryParams.some((param) => url.searchParams.has(param))) {
        return responseWithHeaders(new Response(null, {
          status: 302,
          headers: { Location: '/app' + url.search, 'Cache-Control': 'no-store' },
        }))
      }
      if (isPublicLanding || /^\/coming-soon\/?$/.test(pathname)) {
        return responseWithHeaders(staticAsset(assets['/coming-soon/index.html'], request, false))
      }
      const developerEntry = /^\/app\/?$/.test(pathname)
        || (previewProtected && ['/index.html', '/community/index.html'].includes(pathname))
      if (developerEntry && !await hasPreviewAccess(request, env, url.origin)) {
        return responseWithHeaders(previewAccessRedirect(url.search))
      }
      if (developerEntry || pathname === '/' || pathname === '/index.html') {
        const response = staticAsset(assets['/community/index.html'], request, false)
        if (developerEntry) response.headers.set('Cache-Control', 'private, no-store')
        return responseWithHeaders(response, true)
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
