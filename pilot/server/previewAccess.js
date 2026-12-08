const cookieName = '__Host-sporty-preview'
const duration = 12 * 60 * 60
const encoder = new TextEncoder()
const noStore = { 'Cache-Control': 'private, no-store' }

const keyFor = (env) => crypto.subtle.importKey(
  'raw', encoder.encode(env.SPORTY_DEV_ACCESS_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'],
)

const sign = async (key, message) => new Uint8Array(
  await crypto.subtle.sign('HMAC', key, encoder.encode(message)),
)

const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
const sessionMessage = (origin, expires, env) => ['preview', origin, expires, env.SPORTY_DEV_PASSWORD].join('\0')

function redirect(location, cookie) {
  const headers = new Headers({ ...noStore, Location: location })
  if (cookie) headers.set('Set-Cookie', cookie)
  return new Response(null, { status: 303, headers })
}

function safeNext(value) {
  return typeof value === 'string' && /^\/app(?:\?[^#\r\n]*)?$/.test(value) ? value : '/app'
}

function escapeAttribute(value) {
  return value.replace(/[&"<>]/g, (character) => ({
    '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;',
  })[character])
}

function passwordPage(next, error = false) {
  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#0a0b0d">
  <meta name="robots" content="noindex, nofollow">
  <title>Developer access · Sporty</title>
  <link rel="icon" href="/app-icon-192.png?v=4">
  <link rel="stylesheet" href="/coming-soon/landing.css">
</head>
<body>
  <main class="developer-access">
    <section class="access-panel" aria-labelledby="access-title">
      <p class="brand">Sporty<span aria-hidden="true">.</span></p>
      <h1 id="access-title">Developer access</h1>
      <form method="post" action="/dev-access">
        <input type="hidden" name="next" value="${escapeAttribute(next)}">
        <label for="password">Preview password</label>
        <input type="password" id="password" name="password" autocomplete="current-password" maxlength="256" required${error ? ' aria-invalid="true" aria-describedby="password-error"' : ''}>
        ${error ? '<p class="access-error" id="password-error" role="alert">That password didn’t match. Try again.</p>' : ''}
        <button type="submit" class="developer">Open preview</button>
      </form>
      <a class="access-back" href="/">Back to Sporty</a>
    </section>
  </main>
</body>
</html>`, {
    status: error ? 401 : 200,
    headers: { ...noStore, 'Content-Type': 'text/html; charset=utf-8' },
  })
}

export async function hasPreviewAccess(request, env, origin) {
  if (!env.SPORTY_DEV_ACCESS_KEY || !env.SPORTY_DEV_PASSWORD) return false
  const prefix = cookieName + '='
  const value = request.headers.get('Cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(prefix))?.slice(prefix.length)
  const match = /^(\d{10,12})\.([0-9a-f]{64})$/.exec(value ?? '')
  if (!match || Number(match[1]) <= Math.floor(Date.now() / 1000)) return false
  const signature = Uint8Array.from(match[2].match(/../g), (byte) => Number.parseInt(byte, 16))
  const key = await keyFor(env)
  return crypto.subtle.verify('HMAC', key, signature, encoder.encode(sessionMessage(origin, match[1], env)))
}

export function previewAccessRedirect(search) {
  return redirect('/dev-access?' + new URLSearchParams({ next: '/app' + search }))
}

export async function handlePreviewAccess(request, env, url) {
  const { method } = request
  if (method !== 'GET' && method !== 'POST') {
    return new Response(null, { status: 405, headers: { ...noStore, Allow: 'GET, POST' } })
  }
  if (!env.SPORTY_DEV_ACCESS_KEY || !env.SPORTY_DEV_PASSWORD) {
    return new Response('Developer access is temporarily unavailable.', { status: 503, headers: noStore })
  }
  if (method === 'GET') return passwordPage(safeNext(url.searchParams.get('next')))
  if (request.headers.get('Origin') !== url.origin) {
    return new Response(null, { status: 403, headers: noStore })
  }
  const formType = request.headers.get('Content-Type')?.split(';')[0]
  if (formType !== 'application/x-www-form-urlencoded') {
    return new Response(null, { status: 415, headers: noStore })
  }
  const data = await request.text()
  if (data.length > 4096) return new Response(null, { status: 413, headers: noStore })
  const form = new URLSearchParams(data)
  const next = safeNext(form.get('next'))
  const password = form.get('password')
  if (!password || password.length > 256) return passwordPage(next, true)
  const key = await keyFor(env)
  const expected = await sign(key, 'password:' + env.SPORTY_DEV_PASSWORD)
  const accepted = await crypto.subtle.verify('HMAC', key, expected, encoder.encode('password:' + password))
  if (!accepted) return passwordPage(next, true)

  const expires = Math.floor(Date.now() / 1000) + duration
  const signature = await sign(key, sessionMessage(url.origin, expires, env))
  const cookie = cookieName + '=' + expires + '.' + toHex(signature) +
    '; Path=/; Max-Age=' + duration + '; Secure; HttpOnly; SameSite=Lax'
  return redirect(next, cookie)
}
