import {
  authorizationCodeGrant, buildAuthorizationUrl, calculatePKCECodeChallenge,
  ClientSecretPost, Configuration, enableNonRepudiationChecks, randomNonce,
  randomPKCECodeVerifier, randomState,
} from 'openid-client'
import { importPKCS8, SignJWT } from 'jose'

const path = '/api/account'
const attemptLifetime = 600
const sessionLifetime = 30 * 24 * 60 * 60
const oauthValue = /^[a-zA-Z0-9_-]{43,128}$/
const sessionValue = /^[a-f0-9]{64}$/
const encoder = new TextEncoder()
const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
const hash = async (value) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))))
const seconds = () => Math.floor(Date.now() / 1000)

const google = {
  issuer: 'https://accounts.google.com',
  authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  token_endpoint: 'https://oauth2.googleapis.com/token',
  jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
}
const apple = {
  issuer: 'https://appleid.apple.com',
  authorization_endpoint: 'https://appleid.apple.com/auth/authorize',
  token_endpoint: 'https://appleid.apple.com/auth/token',
  jwks_uri: 'https://appleid.apple.com/auth/keys',
}

function providerSettings(provider, env) {
  if (provider === 'google' && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    return { server: google, id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET }
  }
  if (provider === 'apple' && env.APPLE_SERVICES_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY) {
    return { server: apple, id: env.APPLE_SERVICES_ID }
  }
  return null
}

async function appleClientSecret(env, clientId) {
  const key = await importPKCS8(env.APPLE_PRIVATE_KEY.replaceAll('\\n', '\n'), 'ES256')
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: env.APPLE_KEY_ID })
    .setIssuer(env.APPLE_TEAM_ID)
    .setSubject(clientId)
    .setAudience(apple.issuer)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key)
}

function configuration(settings, secret) {
  return new Configuration(
    settings.server, settings.id, { id_token_signed_response_alg: 'RS256' },
    secret ? ClientSecretPost(secret) : undefined,
  )
}

function cookieName(name) {
  return '__Host-sporty_' + name
}

function cookieValue(request, name) {
  const prefix = cookieName(name) + '='
  return request.headers.get('Cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(prefix))?.slice(prefix.length) ?? ''
}

function cookie(name, value, maxAge) {
  return cookieName(name) + '=' + value + '; Path=/; Max-Age=' + maxAge + '; SameSite=Lax; Secure; HttpOnly'
}

function responseHeaders(cookies) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store' })
  for (const entry of cookies) headers.append('Set-Cookie', entry)
  return headers
}

function json(data, status = 200, cookies = []) {
  return Response.json(data, { status, headers: responseHeaders(cookies) })
}

function returnToSporty(status, cookies = []) {
  const headers = responseHeaders(cookies)
  headers.set('Location', '/?anmeldung=' + status)
  return new Response(null, { status: 303, headers })
}

export async function currentAccount(request, db) {
  const value = cookieValue(request, 'account')
  if (!sessionValue.test(value)) return null
  return db.prepare(`SELECT a.id, a.provider FROM sporty_account_sessions s
    JOIN sporty_accounts a ON a.id = s.account_id
    WHERE s.token_hash = ? AND s.expires_at > ?`).bind(await hash(value), seconds()).first()
}

async function createSession(request, db, provider, subject) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)))
  const previous = cookieValue(request, 'account')
  const subjectHash = await hash(provider + ':' + subject)
  const now = seconds()
  await db.batch([
    db.prepare(`INSERT INTO sporty_accounts (id, provider, subject_hash)
      VALUES (?, ?, ?) ON CONFLICT(provider, subject_hash) DO NOTHING`)
      .bind(crypto.randomUUID(), provider, subjectHash),
    db.prepare(`INSERT INTO sporty_account_sessions (token_hash, account_id, expires_at)
      SELECT ?, id, ? FROM sporty_accounts WHERE provider = ? AND subject_hash = ?`)
      .bind(await hash(token), now + sessionLifetime, provider, subjectHash),
    db.prepare('DELETE FROM sporty_account_sessions WHERE expires_at <= ? OR token_hash = ?')
      .bind(now, sessionValue.test(previous) ? await hash(previous) : ''),
  ])
  return cookie('account', token, sessionLifetime)
}

async function beginSignIn(url, provider, settings) {
  const state = randomState()
  const nonce = randomNonce()
  const verifier = randomPKCECodeVerifier()
  const parameters = {
    redirect_uri: url.origin + path + '/' + provider + '/callback',
    state,
    nonce,
    response_mode: 'query',
  }
  if (provider === 'google') {
    parameters.scope = 'openid'
    parameters.code_challenge = await calculatePKCECodeChallenge(verifier)
    parameters.code_challenge_method = 'S256'
    parameters.prompt = 'select_account'
  }
  // Apple supports a top-level GET return for a code flow without profile scopes.
  const authorizationUrl = buildAuthorizationUrl(configuration(settings), parameters)
  const attempt = [provider, state, nonce, verifier, seconds() + attemptLifetime].join('.')
  return json({ url: authorizationUrl.href }, 200, [cookie('oauth', attempt, attemptLifetime)])
}

async function finishSignIn(request, env, url, provider, settings) {
  const [initiatedProvider, state, nonce, verifier, expiresAt] = cookieValue(request, 'oauth').split('.')
  if (provider !== initiatedProvider || !oauthValue.test(state ?? '') || !oauthValue.test(nonce ?? '') ||
      !oauthValue.test(verifier ?? '') || !/^\d+$/.test(expiresAt ?? '') || Number(expiresAt) <= seconds() ||
      url.searchParams.get('state') !== state) {
    return returnToSporty('expired')
  }
  const expiredAttempt = cookie('oauth', '', 0)
  const failureCookies = [expiredAttempt]
  const error = url.searchParams.get('error')
  if (error === 'access_denied' || error === 'user_cancelled_authorize') return returnToSporty('cancelled', failureCookies)
  if (!settings || error) return returnToSporty('failed', failureCookies)

  try {
    const secret = provider === 'apple' ? await appleClientSecret(env, settings.id) : settings.secret
    const config = configuration(settings, secret)
    enableNonRepudiationChecks(config)
    const tokens = await authorizationCodeGrant(config, url, {
      expectedState: state,
      expectedNonce: nonce,
      pkceCodeVerifier: provider === 'google' ? verifier : undefined,
    })
    const subject = tokens.claims()?.sub
    if (typeof subject !== 'string' || subject.length === 0 || subject.length > 255) {
      return returnToSporty('failed', failureCookies)
    }

    return returnToSporty('ok', [expiredAttempt, await createSession(request, env.DB, provider, subject)])
  } catch {
    return returnToSporty('failed', failureCookies)
  }
}

export async function handleAccount(request, env) {
  const url = new URL(request.url)
  const method = request.method
  const sameOrigin = url.protocol === 'https:' &&
    (url.origin === env.SPORTY_AUTH_ORIGIN || url.origin === env.SPORTY_AUTH_CUSTOM_ORIGIN)
  const googleSettings = sameOrigin ? providerSettings('google', env) : null
  const appleSettings = sameOrigin ? providerSettings('apple', env) : null

  try {
    if (method === 'GET' && url.pathname === path) {
      const providers = { apple: Boolean(appleSettings), google: Boolean(googleSettings) }
      const account = sameOrigin ? await currentAccount(request, env.DB) : null
      return json({ providers, account })
    }
    if (method === 'POST' && (!sameOrigin || request.headers.get('Origin') !== url.origin)) {
      return json({ error: 'Diese Aktion ist nur auf Sporty verfügbar.' }, 403)
    }
    if (method === 'POST' && url.pathname === path + '/sign-out') {
      const value = cookieValue(request, 'account')
      if (sessionValue.test(value)) {
        await env.DB.prepare('DELETE FROM sporty_account_sessions WHERE token_hash = ?').bind(await hash(value)).run()
      }
      return json({ ok: true }, 200, [cookie('account', '', 0), cookie('oauth', '', 0)])
    }

    const match = /^\/api\/account\/(apple|google)\/(start|callback)$/.exec(url.pathname)
    if (match) {
      const [, provider, action] = match
      const settings = provider === 'google' ? googleSettings : appleSettings
      if (method === 'POST' && action === 'start') {
        if (!settings) return json({ error: 'Diese Anmeldung wird noch eingerichtet.' }, 503)
        return await beginSignIn(url, provider, settings)
      }
      if (method === 'GET' && action === 'callback') {
        if (!sameOrigin) return returnToSporty('failed')
        return await finishSignIn(request, env, url, provider, settings)
      }
    }
    return json({ error: 'Diese Kontoseite gibt es nicht.' }, 404)
  } catch {
    return json({ error: 'Sporty konnte gerade keine Verbindung zur Anmeldung herstellen.' }, 503)
  }
}
