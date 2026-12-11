const cookieName = '__Host-sporty-preview'
const duration = 12 * 60 * 60
const maxBetaDuration = 90 * 24 * 60 * 60
const attemptWindow = 5 * 60
const base32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const encoder = new TextEncoder()
const noStore = { 'Cache-Control': 'private, no-store' }

const keyFor = (env) => crypto.subtle.importKey(
  'raw', encoder.encode(env.SPORTY_DEV_ACCESS_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'],
)

const sign = async (key, message) => new Uint8Array(
  await crypto.subtle.sign('HMAC', key, encoder.encode(message)),
)

const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (byte) => Number.parseInt(byte, 16))
const sessionMessage = (origin, expires, env) => ['preview', origin, expires, env.SPORTY_DEV_TOTP_SECRET].join('\0')
const betaInviteMessage = (origin, expires, env) => ['beta-invite', origin, String(expires), env.SPORTY_DEV_TOTP_SECRET].join('\0')

export async function createBetaInviteToken(origin, expires, env) {
  const key = await keyFor(env)
  const signature = await sign(key, betaInviteMessage(origin, expires, env))
  return `${expires}.${toHex(signature)}`
}

function decodeSecret(value) {
  if (!/^[A-Z2-7]{32}$/.test(value ?? '')) return null
  const secret = new Uint8Array(20)
  let buffer = 0
  let bits = 0
  let index = 0
  for (const digit of value) {
    buffer = (buffer << 5) | base32.indexOf(digit)
    bits += 5
    if (bits >= 8) secret[index++] = (buffer >> (bits -= 8)) & 255
  }
  return secret
}

async function matchStep(secret, code, now) {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  const current = Math.floor(now / 30)
  const steps = [current, current - 1, current + 1]
  const matches = await Promise.all(steps.map(async (step) => {
    const message = new DataView(new ArrayBuffer(8))
    message.setBigUint64(0, BigInt(step))
    const result = await crypto.subtle.sign('HMAC', key, message)
    const offset = new Uint8Array(result).at(-1) & 15
    const expected = (new DataView(result).getUint32(offset) & 0x7fffffff) % 1_000_000
    return expected === Number(code) ? step : null
  }))
  return matches.find(step => step !== null) ?? null
}

async function takeAttempt(db, bucket, scope, limit) {
  const result = await db.prepare(`INSERT INTO preview_login_attempts (bucket, scope, count)
    VALUES (?, ?, 1)
    ON CONFLICT (bucket, scope) DO UPDATE SET count = count + 1 WHERE count < ?`)
    .bind(bucket, scope, limit).run()
  return Boolean(result.meta?.changes)
}

async function allowedAttempt(db, key, request, now) {
  const bucket = Math.floor(now / attemptWindow)
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
  const scope = toHex(await sign(key, 'preview-client:' + ip))
  if (!await takeAttempt(db, bucket, scope, 8)) return false
  if (!await takeAttempt(db, bucket, 'global', 40)) return false
  await db.prepare('DELETE FROM preview_login_attempts WHERE bucket < ?').bind(bucket).run()
  return true
}

async function useStep(db, key, secret, step) {
  const scope = toHex(await sign(key, 'preview-totp:' + secret))
  const result = await db.prepare(`INSERT INTO preview_totp_usage (scope, step) VALUES (?, ?)
    ON CONFLICT (scope) DO UPDATE SET step = excluded.step WHERE excluded.step > preview_totp_usage.step`)
    .bind(scope, step).run()
  return Boolean(result.meta?.changes)
}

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

function authenticatorPage(next, status = 200, betaLink = '') {
  const error = status === 429 ? 'Too many attempts. Wait a few minutes and try again.'
    : status === 401 ? 'Use a fresh code from your authenticator app.' : ''
  const betaBox = betaLink ? `<section class="access-beta" aria-live="polite" style="display:grid;gap:8px;margin-bottom:16px">
        <p style="margin:0"><strong>30-Tage-Beta-Link bereit:</strong></p>
        <button type="button" id="beta-invite-link" data-link="${escapeAttribute(betaLink)}" aria-label="30-Tage-Beta-Link kopieren" style="width:100%;padding:12px;border:1px solid #3c464f;border-radius:12px;background:#14181c;color:#f4f6f8;font:13px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;text-align:left;word-break:break-all;cursor:pointer">${escapeAttribute(betaLink)}</button>
        <p id="beta-copy-status" role="status" style="margin:0;font-size:13px;color:#9cd4b5">Auf den Link tippen zum Kopieren.</p>
      </section>` : ''
  const betaScript = betaLink ? '\n  <script src="/coming-soon/dev-access.js" defer></script>' : ''

  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#0a0b0d">
  <meta name="robots" content="noindex, nofollow">
  <meta name="referrer" content="no-referrer">
  <title>Developer access · Sporty</title>
  <link rel="icon" href="/app-icon-192.png?v=4">
  <link rel="stylesheet" href="/coming-soon/landing.css">${betaScript}
</head>
<body>
  <main class="developer-access">
    <section class="access-panel" aria-labelledby="access-title">
      <p class="brand">Sporty<span aria-hidden="true">.</span></p>
      <h1 id="access-title">Developer access</h1>
      ${betaBox}
      <form method="post" action="/dev-access">
        <input type="hidden" name="next" value="${escapeAttribute(next)}">
        <label for="code">Authenticator code</label>
        <input type="text" id="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" required${error ? ' aria-invalid="true" aria-describedby="code-error"' : ''}>
        ${error ? `<p class="access-error" id="code-error" role="alert">${error}</p>` : ''}
        <button type="submit" class="developer">Open preview</button>
        <button type="submit" name="intent" value="beta-invite" class="developer">30-Tage-Beta-Link erzeugen</button>
      </form>
      <a class="access-back" href="/">Back to Sporty</a>
    </section>
  </main>
</body>
</html>`, {
    status,
    headers: { ...noStore, 'Content-Type': 'text/html; charset=utf-8' },
  })
}

export async function hasPreviewAccess(request, env, origin) {
  if (!env.SPORTY_DEV_ACCESS_KEY || !decodeSecret(env.SPORTY_DEV_TOTP_SECRET) || !env.DB) return false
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
  if (!env.SPORTY_DEV_ACCESS_KEY || !decodeSecret(env.SPORTY_DEV_TOTP_SECRET) || !env.DB) {
    return new Response('Developer access is temporarily unavailable.', { status: 503, headers: noStore })
  }
  if (method === 'GET') {
    const next = safeNext(url.searchParams.get('next'))
    const invite = url.searchParams.get('invite')
    if (invite === null) return authenticatorPage(next)
    const now = Math.floor(Date.now() / 1000)
    const key = await keyFor(env)
    try {
      if (!await allowedAttempt(env.DB, key, request, now)) return authenticatorPage(next, 429)
    } catch {
      return new Response('Developer access is temporarily unavailable.', { status: 503, headers: noStore })
    }
    const match = /^(\d{10,12})\.([0-9a-f]{64})$/.exec(invite)
    const inviteExpires = match ? Number(match[1]) : 0
    if (!match || inviteExpires <= now) return authenticatorPage(next, 401)
    const valid = await crypto.subtle.verify(
      'HMAC', key, fromHex(match[2]), encoder.encode(betaInviteMessage(url.origin, inviteExpires, env)),
    )
    if (!valid) return authenticatorPage(next, 401)
    const betaDuration = Math.min(inviteExpires - now, maxBetaDuration)
    const cookieExpires = now + betaDuration
    const signature = await sign(key, sessionMessage(url.origin, cookieExpires, env))
    const cookie = cookieName + '=' + cookieExpires + '.' + toHex(signature) +
      '; Path=/; Max-Age=' + betaDuration + '; Secure; HttpOnly; SameSite=Lax'
    return redirect(next, cookie)
  }
  if (request.headers.get('Origin') !== url.origin) {
    return new Response(null, { status: 403, headers: noStore })
  }
  const formType = request.headers.get('Content-Type')?.split(';')[0]
  if (formType !== 'application/x-www-form-urlencoded') {
    return new Response(null, { status: 415, headers: noStore })
  }
  const reader = request.body?.getReader()
  const decoder = new TextDecoder()
  let data = ''
  let size = 0
  if (reader) {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 4096) {
        await reader.cancel()
        return new Response(null, { status: 413, headers: noStore })
      }
      data += decoder.decode(value, { stream: true })
    }
  }
  const form = new URLSearchParams(data + decoder.decode())
  const next = safeNext(form.get('next'))
  const code = form.get('code') ?? ''
  if (!/^\d{6}$/.test(code)) return authenticatorPage(next, 401)
  const now = Math.floor(Date.now() / 1000)
  const key = await keyFor(env)
  try {
    if (!await allowedAttempt(env.DB, key, request, now)) return authenticatorPage(next, 429)
    const step = await matchStep(decodeSecret(env.SPORTY_DEV_TOTP_SECRET), code, now)
    if (step === null || !await useStep(env.DB, key, env.SPORTY_DEV_TOTP_SECRET, step)) {
      return authenticatorPage(next, 401)
    }
  } catch {
    return new Response('Developer access is temporarily unavailable.', { status: 503, headers: noStore })
  }

  if (form.get('intent') === 'beta-invite') {
    const betaExpires = now + 30 * 24 * 60 * 60
    const token = await createBetaInviteToken(url.origin, betaExpires, env)
    const link = `${url.origin}/dev-access?invite=${token}`
    return authenticatorPage(next, 200, link)
  }

  const expires = now + duration
  const signature = await sign(key, sessionMessage(url.origin, expires, env))
  const cookie = cookieName + '=' + expires + '.' + toHex(signature) +
    '; Path=/; Max-Age=' + duration + '; Secure; HttpOnly; SameSite=Lax'
  return redirect(next, cookie)
}
