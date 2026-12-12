import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { exportJWK, exportPKCS8, generateKeyPair, jwtVerify, SignJWT } from 'jose'
import { handleAccount } from '../server/accounts.js'
import { handleApi } from '../server/api.js'
import { createWorker } from '../server/index.js'
import { createBetaInviteToken } from '../server/previewAccess.js'

const origin = 'https://sporty.test'
const journal = JSON.parse(readFileSync(new URL('../../drizzle/meta/_journal.json', import.meta.url), 'utf8'))
const migrations = journal.entries.map(({ tag }) =>
  readFileSync(new URL('../../drizzle/' + tag + '.sql', import.meta.url), 'utf8'))

test('public landing preserves the Sporty app, OAuth returns and shared routes', async () => {
  const customOrigin = 'https://sporty-app.de'
  const assets = Object.fromEntries(Object.entries({
    '/coming-soon/index.html': 'Coming soon',
    '/community/index.html': 'Sporty community',
    '/index.html': 'Sporty rounds',
  }).map(([path, text]) => [path, { type: 'text/html', size: text.length, body: btoa(text) }]))
  const worker = createWorker(assets)
  const env = { SPORTY_AUTH_CUSTOM_ORIGIN: customOrigin }
  const get = (path, site = customOrigin) => worker.fetch(new Request(site + path), env)

  assert.equal(await (await get('/?utm_source=linkedin')).text(), 'Coming soon')
  assert.equal(await (await get('/', origin)).text(), 'Coming soon')
  assert.equal((await get('/index.html', origin)).status, 303)
  assert.equal((await get('/community/index.html', origin)).status, 303)
  assert.equal((await get('/app')).headers.get('Location'), '/dev-access?next=%2Fapp')
  for (const search of ['?anmeldung=ok', '?post=123', '?profil=user', '?rundensport=tennis']) {
    const response = await get('/' + search)
    assert.equal(response.status, 302)
    assert.equal(response.headers.get('Location'), '/app' + search)
  }
  assert.equal(await (await get('/r/example')).text(), 'Sporty rounds')
  assert.equal(await (await get('/mitspielen')).text(), 'Sporty rounds')
  const www = await get('/app?post=123', 'https://www.sporty-app.de')
  assert.equal(www.status, 308)
  assert.equal(www.headers.get('Location'), 'https://sporty-app.de/app?post=123')
})

test('developer preview requires a fresh authenticator code and a valid host-bound session', async (t) => {
  const now = 1796776000000
  t.mock.method(Date, 'now', () => now)
  const codeAt = (offset = 0) => {
    const input = Buffer.alloc(8)
    input.writeBigUInt64BE(BigInt(Math.floor(now / 30000) + offset))
    const hash = createHmac('sha1', '12345678901234567890').update(input).digest()
    const value = (hash.readUInt32BE(hash.at(-1) & 15) & 0x7fffffff) % 1_000_000
    return String(value).padStart(6, '0')
  }
  const customOrigin = 'https://sporty-app.de'
  const html = 'Sporty community'
  const worker = createWorker({
    '/community/index.html': { type: 'text/html', size: html.length, body: btoa(html) },
  })
  const env = {
    SPORTY_AUTH_CUSTOM_ORIGIN: customOrigin,
    DB: testDatabase(t),
    SPORTY_DEV_TOTP_SECRET: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
    SPORTY_DEV_ACCESS_KEY: 'test-only-worker-signing-key',
  }
  const get = (path, cookie = '', site = customOrigin, config = env) =>
    worker.fetch(new Request(site + path, { headers: { Cookie: cookie } }), config)
  const login = (code, refererOrigin = customOrigin) => worker.fetch(new Request(customOrigin + '/dev-access', {
    method: 'POST', headers: { Origin: refererOrigin },
    body: new URLSearchParams({ code, next: '/app?post=123' }),
  }), env)

  const locked = await get('/app?post=123')
  assert.equal(locked.status, 303)
  assert.equal(locked.headers.get('Location'), '/dev-access?next=%2Fapp%3Fpost%3D123')
  for (const alternate of ['/index.html', '/community/index.html']) {
    assert.equal((await get(alternate)).status, 303)
  }
  for (const query of ['//example.com', '/app?x="<svg>']) {
    const form = await get('/dev-access?' + new URLSearchParams({ next: query }))
    const page = await form.text()
    assert.match(page, /autocomplete="one-time-code"/)
    assert.doesNotMatch(page, /example\.com|<svg>|GEZDGNBV|type="password"/)
  }
  assert.equal((await login('wrong')).status, 401)
  assert.equal((await login(codeAt(-2))).status, 401)
  assert.equal((await login(codeAt(), origin)).status, 403)
  const unlocked = await login(codeAt())
  assert.equal((await login(codeAt())).status, 401)
  assert.equal((await login(codeAt(1))).status, 303)
  for (let attempt = 0; attempt < 4; attempt++) await login(codeAt(-2))
  assert.equal((await login(codeAt(1))).status, 429)
  assert.equal(unlocked.status, 303)
  assert.equal(unlocked.headers.get('Location'), '/app?post=123')
  const session = unlocked.headers.get('Set-Cookie')
  assert.match(session, /__Host-sporty-preview=.*; Path=\/; Max-Age=43200; Secure; HttpOnly; SameSite=Lax/)
  const cookie = session.split(';')[0]
  const allowed = await get('/app', cookie)
  assert.equal(await allowed.text(), html)
  assert.equal(allowed.headers.get('Cache-Control'), 'private, no-store')
  assert.equal((await get('/app', cookie, origin)).status, 303)
  assert.equal((await get('/app', cookie + 'a')).status, 303)
  assert.equal((await get('/app', cookie, customOrigin, { ...env, SPORTY_DEV_TOTP_SECRET: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567' })).status, 303)

  const betaEnv = { ...env, DB: testDatabase(t) }
  const getBeta = (path, cookie) => get(path, cookie, customOrigin, betaEnv)

  // Signed beta invite link grants persistent preview access without entering a TOTP code
  const betaExpires = Math.floor(now / 1000) + 30 * 86400
  const betaToken = await createBetaInviteToken(customOrigin, betaExpires, env)
  const redeemed = await getBeta('/dev-access?' + new URLSearchParams({ invite: betaToken, next: '/app?rundensport=tennis' }))
  assert.equal(redeemed.status, 303)
  assert.equal(redeemed.headers.get('Location'), '/app?rundensport=tennis')
  const betaSetCookie = redeemed.headers.get('Set-Cookie')
  assert.match(betaSetCookie, /__Host-sporty-preview=.*; Path=\/; Max-Age=2592000; Secure; HttpOnly; SameSite=Lax/)
  const betaCookie = betaSetCookie.split(';')[0]
  assert.equal(await (await getBeta('/app', betaCookie)).text(), html)

  // Tampered or expired beta invite links are rejected
  assert.equal((await getBeta('/dev-access?invite=' + betaToken.slice(0, -1) + (betaToken.endsWith('0') ? '1' : '0'))).status, 401)
  const expiredToken = await createBetaInviteToken(customOrigin, Math.floor(now / 1000) - 10, env)
  assert.equal((await getBeta('/dev-access?invite=' + expiredToken)).status, 401)
  const mint = (code) => worker.fetch(new Request(customOrigin + '/dev-access', {
    method: 'POST',
    headers: { Origin: customOrigin },
    body: new URLSearchParams({ code, next: '/app', intent: 'beta-invite' }),
  }), betaEnv)
  assert.equal((await mint('not-a-code')).status, 401)
  const minted = await mint(codeAt())
  assert.equal(minted.status, 200)
  assert.equal(minted.headers.get('Cache-Control'), 'private, no-store')
  assert.ok((await minted.text()).includes(customOrigin + '/dev-access?invite=' + betaToken))
  assert.equal((await mint(codeAt())).status, 401)

})

function testDatabase(t) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  sqlite.exec('PRAGMA foreign_keys = ON')
  for (const migration of migrations) sqlite.exec(migration)

  function prepare(sql, params = []) {
    const statement = sqlite.prepare(sql)

    function execute() {
      if (statement.columns().length > 0) {
        return { success: true, results: statement.all(...params), meta: { changes: 0 } }
      }
      const result = statement.run(...params)
      return { success: true, results: [], meta: { changes: result.changes, last_row_id: result.lastInsertRowid } }
    }

    return {
      execute,
      bind: (...values) => prepare(sql, values),
      async first(column) {
        const row = statement.get(...params)
        return (column === undefined ? row : row?.[column]) ?? null
      },
      all: async () => execute(),
      run: async () => execute(),
    }
  }

  return {
    prepare,
    async batch(statements) {
      sqlite.exec('BEGIN')
      try {
        const results = statements.map((statement) => statement.execute())
        sqlite.exec('COMMIT')
        return results
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
  }
}

function browser(env) {
  let cookie
  return async (path, { method = 'GET', body, refererOrigin = origin, contentType = 'application/json' } = {}) => {
    const headers = new Headers()
    if (cookie) headers.set('Cookie', cookie)
    if (method !== 'GET') headers.set('Origin', refererOrigin)
    if (body !== undefined) headers.set('Content-Type', contentType)
    const request = new Request(`${origin}${path}`, { method, headers, body: JSON.stringify(body) })
    const response = await handleApi(request, env)
    const cookies = response.headers.getSetCookie()
    if (cookies.length > 0) cookie = cookies[0].split(';', 1)[0]
    return { status: response.status, ok: response.ok, cookies, data: await response.json() }
  }
}

function roundFields(daysFromNow = 2) {
  return {
    venue: 'Tennispark',
    address: 'Parkweg 1, Berlin',
    level: 'Anfänger',
    startsAt: new Date(Date.now() + daysFromNow * 86400000).toISOString(),
    durationMinutes: 90,
    capacity: 1,
    costCents: 500,
  }
}

async function setupRound(t) {
  const env = { DB: testDatabase(t) }
  const host = browser(env)
  const partner = browser(env)
  const secondPartner = browser(env)
  const outsider = browser(env)
  const fields = roundFields()
  const created = await host('/api/groups', {
    method: 'POST',
    body: { ...fields, title: 'Tennis am Samstag', hostName: 'Alex', sport: 'tennis' },
  })
  assert.equal(created.ok, true, JSON.stringify(created.data))
  assert.equal(typeof created.data.groupId, 'string')
  assert.equal(typeof created.data.roundId, 'string')
  assert.match(created.cookies[0], /^__Host-sporty_pilot_session=/i)
  assert.match(created.cookies[0], /;\s*HttpOnly\b/i)
  assert.match(created.cookies[0], /;\s*SameSite=Lax\b/i)
  assert.match(created.cookies[0], /;\s*Secure\b/i)

  const groupPath = `/api/groups/${created.data.groupId}`
  const roundPath = `/api/rounds/${created.data.roundId}`
  return { env, host, partner, secondPartner, outsider, groupPath, roundPath, fields, created }
}

function requestPlace(guest, roundPath, name) {
  return guest(`${roundPath}/requests`, { method: 'POST', body: { name } })
}

function updateRequest(actor, roundPath, requestId, action) {
  return actor(`${roundPath}/requests/${requestId}`, { method: 'PATCH', body: { action } })
}

test('real provider tokens establish isolated Sporty accounts and sign-out revokes the session', async (t) => {
  const customOrigin = 'https://app.sporty.test'
  const providerKeys = await generateKeyPair('RS256', { extractable: true })
  const appleClient = await generateKeyPair('ES256', { extractable: true })
  const jwk = { ...await exportJWK(providerKeys.publicKey), alg: 'RS256', kid: 'provider-key', use: 'sig' }
  const env = {
    DB: testDatabase(t),
    SPORTY_AUTH_ORIGIN: origin,
    SPORTY_AUTH_CUSTOM_ORIGIN: customOrigin,
    GOOGLE_CLIENT_ID: 'sporty-google-client',
    GOOGLE_CLIENT_SECRET: 'test-secret',
    APPLE_SERVICES_ID: 'test.sporty.web',
    APPLE_TEAM_ID: 'TESTTEAMID',
    APPLE_KEY_ID: 'TESTKEY',
    APPLE_PRIVATE_KEY: await exportPKCS8(appleClient.privateKey),
  }
  const path = '/api/account'
  const requests = new Map()
  const redeemed = new Set()
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input)
    if (url.pathname === '/oauth2/v3/certs' || url.pathname === '/auth/keys') return Response.json({ keys: [jwk] })
    const fields = new URLSearchParams(options.body)
    const code = fields.get('code')
    const attempt = requests.get(code)
    assert.ok(attempt)
    assert.equal(redeemed.has(code), false)
    redeemed.add(code)
    const { provider, authorization, otherNonce, siteOrigin } = attempt
    const expectedRedirect = siteOrigin + path + '/' + provider + '/callback'
    assert.equal(fields.get('redirect_uri'), expectedRedirect)
    assert.equal(fields.get('client_id'), authorization.searchParams.get('client_id'))
    let issuer
    if (provider === 'google') {
      assert.equal(url.href, 'https://oauth2.googleapis.com/token')
      assert.equal(fields.get('client_secret'), env.GOOGLE_CLIENT_SECRET)
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fields.get('code_verifier')))
      assert.equal(Buffer.from(digest).toString('base64url'), authorization.searchParams.get('code_challenge'))
      issuer = 'https://accounts.google.com'
    } else {
      assert.equal(url.href, 'https://appleid.apple.com/auth/token')
      await jwtVerify(fields.get('client_secret'), appleClient.publicKey, {
        audience: 'https://appleid.apple.com', issuer: env.APPLE_TEAM_ID, subject: env.APPLE_SERVICES_ID,
      })
      assert.equal(fields.has('code_verifier'), false)
      issuer = 'https://appleid.apple.com'
    }

    return Response.json({
      token_type: 'Bearer',
      access_token: 'fixture-access-token',
      id_token: await new SignJWT({ nonce: otherNonce ? 'different-nonce' : authorization.searchParams.get('nonce') })
        .setProtectedHeader({ alg: 'RS256', kid: jwk.kid })
        .setAudience(authorization.searchParams.get('client_id'))
        .setIssuer(issuer)
        .setSubject('provider-user-123')
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(providerKeys.privateKey),
    })
  })

  function request(route, options = {}) {
    const { method = 'GET', cookies = [], siteOrigin = origin, initiator = siteOrigin } = options
    const headers = { Cookie: cookies.map((value) => value.split(';', 1)[0]).join('; ') }
    if (method === 'POST') headers.Origin = initiator
    return handleAccount(new Request(siteOrigin + path + route, { headers, method }), env)
  }

  async function begin(provider, otherNonce = false, siteOrigin = origin) {
    const start = await request('/' + provider + '/start', { method: 'POST', siteOrigin })
    assert.equal(start.status, 200)
    const authorization = new URL((await start.json()).url)
    const cookies = start.headers.getSetCookie()
    assert.match(cookies[0], /^__Host-sporty_oauth=.*SameSite=Lax; Secure; HttpOnly$/)
    assert.equal(authorization.searchParams.get('response_type'), 'code')
    assert.equal(authorization.searchParams.get('response_mode'), 'query')
    assert.equal(authorization.searchParams.get('scope'), provider === 'google' ? 'openid' : null)
    assert.equal(authorization.origin, provider === 'google' ? 'https://accounts.google.com' : 'https://appleid.apple.com')
    const code = crypto.randomUUID()
    requests.set(code, { provider, authorization, otherNonce, siteOrigin })
    const callback = '/' + provider + '/callback?' + new URLSearchParams({ code, state: authorization.searchParams.get('state') })
    return { callback, cookies }
  }

  async function complete(provider, siteOrigin = origin) {
    const { callback, cookies } = await begin(provider, false, siteOrigin)
    const response = await request(callback, { cookies, siteOrigin })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), '/?anmeldung=ok')
    const accountCookies = response.headers.getSetCookie().filter((entry) => entry.startsWith('__Host-sporty_account='))
    assert.equal(accountCookies.length, 1)
    assert.match(accountCookies[0], /SameSite=Lax; Secure; HttpOnly$/)
    const status = await request('', { cookies: accountCookies, siteOrigin })
    assert.match(status.headers.get('Cache-Control'), /no-store/)
    const { account } = await status.json()
    assert.equal(account.provider, provider)
    return { id: account.id, cookies: accountCookies }
  }

  assert.deepEqual(await (await request('')).json(), { providers: { apple: true, google: true }, account: null })
  assert.equal((await request('/google/start', { method: 'POST', initiator: 'https://other.test' })).status, 403)
  assert.equal((await request('/google/start', { method: 'POST', siteOrigin: customOrigin, initiator: origin })).status, 403)
  assert.equal((await request('/google/start', { method: 'POST', siteOrigin: 'https://unrelated.test' })).status, 403)
  const badNonce = await begin('google', true)
  const noCookie = await request(badNonce.callback)
  assert.equal(noCookie.headers.get('Location'), '/?anmeldung=expired')
  const wrongNonce = await request(badNonce.callback, { cookies: badNonce.cookies })
  assert.equal(wrongNonce.headers.get('Location'), '/?anmeldung=failed')
  assert.equal(wrongNonce.headers.getSetCookie().some((entry) => entry.startsWith('__Host-sporty_account=')), false)

  const firstGoogle = await complete('google')
  const secondGoogle = await complete('google')
  const customGoogle = await complete('google', customOrigin)
  assert.equal(firstGoogle.id, secondGoogle.id)
  assert.equal(firstGoogle.id, customGoogle.id)
  assert.notEqual(firstGoogle.cookies[0], secondGoogle.cookies[0])
  const apple = await complete('apple')
  assert.notEqual(firstGoogle.id, apple.id)

  assert.equal((await request('/sign-out', { method: 'POST', cookies: firstGoogle.cookies })).status, 200)
  assert.equal((await (await request('', { cookies: firstGoogle.cookies })).json()).account, null)
  assert.equal((await (await request('', { cookies: secondGoogle.cookies })).json()).account.id, secondGoogle.id)
})

test('the public Sporty site reports unavailable providers before registration', async (t) => {
  const env = { DB: testDatabase(t), SPORTY_AUTH_ORIGIN: origin }
  const base = origin + '/api/account'
  const status = await handleAccount(new Request(base), env)
  assert.deepEqual(await status.json(), { providers: { apple: false, google: false }, account: null })
  const start = await handleAccount(new Request(base + '/apple/start', { method: 'POST', headers: { Origin: origin } }), env)
  assert.equal(start.status, 503)
  assert.deepEqual(start.headers.getSetCookie(), [])
})

test('public link previews the round and requests stay private across independent sessions', async (t) => {
  const { host, partner, secondPartner, outsider, groupPath, roundPath, created } = await setupRound(t)

  const preview = await outsider(roundPath)
  assert.equal(preview.ok, true)
  assert.equal(preview.data.group.title, 'Tennis am Samstag')
  assert.equal(preview.data.round.venue, 'Tennispark')
  assert.equal(preview.data.round.costCents, 500)
  assert.equal(preview.data.round.openSpots, 1)
  assert.equal(preview.data.isHost, false)
  assert.equal(preview.data.myRequest, null)
  assert.deepEqual(preview.data.requests, [])
  assert.deepEqual(preview.cookies, [])

  const joined = await requestPlace(partner, roundPath, 'Lina')
  assert.equal(joined.ok, true, JSON.stringify(joined.data))
  assert.equal(joined.data.status, 'pending')
  assert.equal(typeof joined.data.requestId, 'string')
  assert.notEqual(joined.cookies[0], created.cookies[0])
  const otherRequest = await requestPlace(secondPartner, roundPath, 'Kaya')
  assert.equal(otherRequest.ok, true, JSON.stringify(otherRequest.data))

  const ownRound = (await partner(roundPath)).data
  assert.equal(ownRound.myRequest.id, joined.data.requestId)
  assert.deepEqual(ownRound.requests, [])
  assert.equal(JSON.stringify(ownRound).includes('Kaya'), false)
  const hostRound = (await host(roundPath)).data
  assert.equal(hostRound.isHost, true)
  assert.deepEqual(hostRound.requests.map(({ name }) => name).sort(), ['Kaya', 'Lina'])
  const publicRound = (await outsider(roundPath)).data
  const publicGroup = (await outsider(groupPath)).data
  assert.deepEqual(publicRound.requests, [])
  assert.equal(publicRound.myRequest, null)
  assert.equal(publicGroup.isHost, false)
  assert.equal(publicGroup.rounds.length, 1)
  for (const payload of [publicRound, publicGroup]) {
    const serialized = JSON.stringify(payload)
    assert.equal(serialized.includes('Lina'), false)
    assert.equal(serialized.includes('Kaya'), false)
    assert.equal(serialized.includes(created.cookies[0].split(';', 1)[0]), false)
  }

  const hostOverview = (await host('/api/me')).data
  assert.equal(hostOverview.groups.some(({ id }) => id === created.data.groupId), true)
  const partnerOverview = (await partner('/api/me')).data
  assert.deepEqual(partnerOverview.groups, [])
  assert.equal(partnerOverview.requests.length, 1)
  assert.equal(partnerOverview.requests[0].roundId, created.data.roundId)
  assert.deepEqual((await outsider('/api/me')).data, { groups: [], requests: [] })
})

test('my activity shows the next active hosted round and private participation status', async (t) => {
  const { host, partner, secondPartner, outsider, groupPath, roundPath, created } = await setupRound(t)
  const bjj = await outsider('/api/groups', {
    method: 'POST',
    body: { ...roundFields(3), title: 'Freitag Open Mat', hostName: 'Jo', sport: 'bjj', venue: 'Matte in Berlin' },
  })
  assert.equal(bjj.ok, true, JSON.stringify(bjj.data))
  const next = await host(`${groupPath}/rounds`, { method: 'POST', body: roundFields(4) })
  assert.equal(next.ok, true, JSON.stringify(next.data))
  const accepted = await requestPlace(partner, roundPath, 'Lina')
  assert.equal(accepted.ok, true, JSON.stringify(accepted.data))
  assert.equal((await requestPlace(secondPartner, roundPath, 'Kaya')).ok, true)
  assert.equal((await updateRequest(host, roundPath, accepted.data.requestId, 'accept')).ok, true)
  assert.equal((await requestPlace(partner, `/api/rounds/${bjj.data.roundId}`, 'Lina')).ok, true)

  const hostActivity = (await host('/api/me')).data
  assert.deepEqual(hostActivity.groups.map(({ id }) => id), [created.data.groupId])
  const firstRound = hostActivity.groups[0].nextRound
  assert.equal(firstRound.id, created.data.roundId)
  assert.equal(firstRound.confirmedCount, 1)
  assert.equal(firstRound.pendingCount, 1)
  assert.equal(firstRound.openSpots, 0)
  assert.deepEqual(hostActivity.requests, [])
  assert.doesNotMatch(JSON.stringify(hostActivity), /Lina|Kaya/)

  const guestActivity = (await partner('/api/me')).data
  assert.deepEqual(guestActivity.groups, [])
  assert.deepEqual(guestActivity.requests.map(({ sport, status, venue }) => ({ sport, status, venue })), [
    { sport: 'bjj', status: 'pending', venue: 'Matte in Berlin' },
    { sport: 'tennis', status: 'accepted', venue: 'Tennispark' },
  ])
  assert.doesNotMatch(JSON.stringify(guestActivity), /Kaya|pendingCount|confirmedCount/)
  const otherHostActivity = (await outsider('/api/me')).data
  assert.deepEqual(otherHostActivity.groups.map(({ id }) => id), [bjj.data.groupId])

  assert.equal((await host(`${roundPath}/cancel`, { method: 'POST', body: {} })).ok, true)
  const afterCancellation = (await host('/api/me')).data.groups[0].nextRound
  assert.equal(afterCancellation.id, next.data.roundId)
  assert.equal(afterCancellation.confirmedCount, 0)
  assert.equal(afterCancellation.pendingCount, 0)
  assert.equal((await host(`/api/rounds/${next.data.roundId}/cancel`, { method: 'POST', body: {} })).ok, true)
  assert.equal((await host('/api/me')).data.groups[0].nextRound, null)
})

test('public and guest sessions cannot approve, cancel, or schedule a round for the host', async (t) => {
  const { host, partner, secondPartner, outsider, groupPath, roundPath } = await setupRound(t)
  const joined = await requestPlace(partner, roundPath, 'Lina')
  const second = await requestPlace(secondPartner, roundPath, 'Kaya')
  assert.equal(joined.ok, true)
  assert.equal(second.ok, true)

  for (const actor of [partner, outsider]) {
    assert.equal((await updateRequest(actor, roundPath, joined.data.requestId, 'accept')).ok, false)
    assert.equal((await updateRequest(actor, roundPath, second.data.requestId, 'withdraw')).ok, false)
    assert.equal((await actor(`${roundPath}/cancel`, { method: 'POST', body: {} })).ok, false)
    assert.equal((await actor(`${groupPath}/rounds`, { method: 'POST', body: roundFields(9) })).ok, false)
  }
  const verified = (await host(roundPath)).data
  assert.equal(verified.round.state, 'scheduled')
  assert.equal(verified.round.openSpots, 1)
  assert.deepEqual(verified.requests.map(({ status }) => status), ['pending', 'pending'])

  assert.equal((await updateRequest(host, roundPath, joined.data.requestId, 'decline')).ok, true)
  assert.equal((await partner(roundPath)).data.myRequest.status, 'declined')
})

test('concurrent decisions protect the last seat and withdrawal makes it available again', async (t) => {
  const { host, partner, secondPartner, roundPath } = await setupRound(t)
  const people = [partner, secondPartner]
  const requests = await Promise.all(people.map((person, index) => requestPlace(person, roundPath, `Gast ${index + 1}`)))
  for (const request of requests) assert.equal(request.ok, true, JSON.stringify(request.data))

  const confirmations = await Promise.all(requests.map(({ data }) => updateRequest(host, roundPath, data.requestId, 'accept')))
  const winner = confirmations.findIndex(({ ok }) => ok)
  assert.notEqual(winner, -1)
  assert.equal(confirmations.filter(({ ok }) => ok).length, 1)
  const loser = 1 - winner
  const after = (await host(roundPath)).data
  assert.equal(after.round.openSpots, 0)
  assert.equal(after.requests.filter(({ status }) => status === 'accepted').length, 1)
  assert.equal((await people[winner](roundPath)).data.myRequest.status, 'accepted')
  assert.equal((await people[loser](roundPath)).data.myRequest.status, 'pending')

  const withdrawal = await updateRequest(people[winner], roundPath, requests[winner].data.requestId, 'withdraw')
  assert.equal(withdrawal.ok, true, JSON.stringify(withdrawal.data))
  assert.equal((await people[winner](roundPath)).data.myRequest.status, 'withdrawn')
  assert.equal((await host(roundPath)).data.round.openSpots, 1)
  assert.equal((await updateRequest(host, roundPath, requests[loser].data.requestId, 'accept')).ok, true)
  assert.equal((await host(roundPath)).data.round.openSpots, 0)
})

test('a guest retry cannot reserve a second request from the same session', async (t) => {
  const { host, partner, roundPath } = await setupRound(t)
  const first = await requestPlace(partner, roundPath, 'Lina')
  assert.equal(first.ok, true)
  const retry = await requestPlace(partner, roundPath, 'Lina')
  if (retry.ok) assert.equal(retry.data.requestId, first.data.requestId)
  const result = (await host(roundPath)).data
  assert.equal(result.requests.length, 1)
  assert.equal(result.requests[0].id, first.data.requestId)
})

test('a second date belongs to the same group and shared cancellations are reflected across devices', async (t) => {
  const { host, partner, outsider, groupPath, roundPath, created } = await setupRound(t)
  const joined = await requestPlace(partner, roundPath, 'Lina')
  assert.equal(joined.ok, true)
  assert.equal((await updateRequest(host, roundPath, joined.data.requestId, 'accept')).ok, true)

  const next = await host(`${groupPath}/rounds`, { method: 'POST', body: roundFields(9) })
  assert.equal(next.ok, true, JSON.stringify(next.data))
  const nextPath = `/api/rounds/${next.data.roundId}`
  const updatedGroup = (await outsider(groupPath)).data
  assert.equal(updatedGroup.rounds.length, 2)
  assert.ok(updatedGroup.rounds.every(({ groupId }) => groupId === created.data.groupId))
  assert.equal((await partner(roundPath)).data.nextRound.id, next.data.roundId)

  const cancellation = await host(`${roundPath}/cancel`, { method: 'POST', body: {} })
  assert.equal(cancellation.ok, true, JSON.stringify(cancellation.data))
  assert.equal((await partner(roundPath)).data.round.state, 'cancelled')
  assert.equal((await outsider(roundPath)).data.round.state, 'cancelled')
  assert.equal((await partner('/api/me')).data.requests[0].roundState, 'cancelled')
  assert.equal((await requestPlace(outsider, roundPath, 'Robin')).ok, false)
  assert.equal((await outsider(nextPath)).data.round.state, 'scheduled')
  assert.equal((await requestPlace(partner, nextPath, 'Lina')).ok, true)
})

test('server validates round data, matches origin and requires JSON for writes', async (t) => {
  const guest = browser({ DB: testDatabase(t) })
  const body = { ...roundFields(), title: 'Tennis am Samstag', hostName: 'Alex', sport: 'tennis' }
  const invalidRounds = [
    { ...body, capacity: 0 },
    { ...body, costCents: -1 },
    { ...body, startsAt: roundFields(-2).startsAt },
    { ...body, title: 'x'.repeat(5000) },
  ]
  for (const invalid of invalidRounds) {
    const rejected = await guest('/api/groups', { method: 'POST', body: invalid })
    assert.equal(rejected.ok, false)
    assert.equal(typeof rejected.data.error, 'string')
  }
  const deniedOrigin = await guest('/api/groups', { method: 'POST', body, refererOrigin: 'https://other.example' })
  assert.equal(deniedOrigin.ok, false)
  assert.equal(typeof deniedOrigin.data.error, 'string')
  const deniedType = await guest('/api/groups', { method: 'POST', body, contentType: 'text/plain' })
  assert.equal(deniedType.ok, false)
  assert.equal(typeof deniedType.data.error, 'string')
  assert.deepEqual((await guest('/api/me')).data, { groups: [], requests: [] })
})

test('all 5 core sports support group and round creation and invalid sports are rejected', async (t) => {
  const env = { DB: testDatabase(t) }
  const host = browser(env)
  const guest = browser(env)
  const cases = [
    { sport: 'tennis', title: 'Tennis am Grunewald', venue: 'LTTC „Rot-Weiß“ e. V.', address: 'Gottfried-von-Cramm-Weg 47–55, 14193 Berlin' },
    { sport: 'bjj', title: 'Freitag Open Mat', venue: 'Fenriz Gym / Gracie Academy', address: 'Lobeckstraße 36, 10969 Berlin' },
    { sport: 'fussball', title: 'Kleinfeld am Abend', venue: 'Tempelhofer Feld', address: 'Tempelhofer Damm 45, 12101 Berlin' },
    { sport: 'laufen', title: 'Tempoläufe im Park', venue: 'Großer Tiergarten', address: 'Straße des 17. Juni, 10785 Berlin' },
    { sport: 'basketball', title: '3x3 auf dem Freiplatz', venue: 'Boxhagener Platz Basketballfeld', address: 'Boxhagener Platz, 10245 Berlin' },
  ]

  for (const [index, entry] of cases.entries()) {
    const created = await host('/api/groups', {
      method: 'POST',
      body: {
        ...roundFields(index + 2),
        title: entry.title,
        hostName: 'Mika',
        sport: entry.sport,
        venue: entry.venue,
        address: entry.address,
      },
    })
    assert.equal(created.status, 201, JSON.stringify(created.data))
    const group = await guest(`/api/groups/${created.data.groupId}`)
    assert.equal(group.status, 200)
    assert.equal(group.data.group.sport, entry.sport)
    assert.equal(group.data.rounds.length, 1)

    const round = await guest(`/api/rounds/${created.data.roundId}`)
    assert.equal(round.status, 200)
    assert.equal(round.data.group.sport, entry.sport)
    assert.equal(round.data.round.venue, entry.venue)
    assert.equal(round.data.round.address, entry.address)
  }

  const activity = await host('/api/me')
  assert.equal(activity.status, 200)
  assert.deepEqual(
    activity.data.groups.map(({ sport }) => sport).sort(),
    ['basketball', 'bjj', 'fussball', 'laufen', 'tennis'],
  )

  for (const invalidSport of ['schwimmen', 'klettern', 'unknown', '']) {
    const rejected = await host('/api/groups', {
      method: 'POST',
      body: { ...roundFields(2), title: 'Ungültige Sportart', hostName: 'Mika', sport: invalidSport },
    })
    assert.equal(rejected.status, 400)
    assert.equal(typeof rejected.data.error, 'string')
    assert.match(rejected.data.error, /Tennis.*BJJ.*Fußball.*Laufen.*Basketball/)
  }
})

test('0008_pilot_core_sports.sql preserves existing rounds, requests, and feed links in a foreign-key-safe transaction', (t) => {
  const migrationIndex = journal.entries.findIndex(({ tag }) => tag === '0008_pilot_core_sports')
  assert.ok(migrationIndex > 0, '0008_pilot_core_sports must be registered in _journal.json')
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  sqlite.exec('PRAGMA foreign_keys = ON')

  for (const sql of migrations.slice(0, migrationIndex)) {
    sqlite.exec(sql)
  }

  const now = '2026-12-10T10:00:00.000Z'
  const future = '2026-12-20T18:00:00.000Z'
  sqlite.prepare(`INSERT INTO pilot_groups (id, owner_hash, title, host_name, sport, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .run('group-tennis', 'owner-1', 'Tennisrunde', 'Alex', 'tennis', now)
  sqlite.prepare(`INSERT INTO pilot_groups (id, owner_hash, title, host_name, sport, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .run('group-bjj', 'owner-2', 'BJJ-Matte', 'Jo', 'bjj', now)
  sqlite.prepare(`INSERT INTO pilot_rounds (id, group_id, starts_at, duration_minutes, venue, address, level, capacity, cost_cents, state, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)`)
    .run('round-tennis', 'group-tennis', future, 90, 'Tennispark', 'Parkweg 1, Berlin', 'Mittel', 2, 500, now)
  sqlite.prepare(`INSERT INTO pilot_rounds (id, group_id, starts_at, duration_minutes, venue, address, level, capacity, cost_cents, state, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)`)
    .run('round-bjj', 'group-bjj', future, 60, 'Fenriz Gym', 'Lobeckstraße 36, Berlin', 'Alle Gürtel', 4, 0, now)
  sqlite.prepare(`INSERT INTO pilot_requests (id, round_id, visitor_hash, name, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'accepted', ?, ?)`)
    .run('req-1', 'round-tennis', 'visitor-1', 'Lina', now, now)
  sqlite.prepare(`INSERT INTO community_profiles (id, session_hash, name) VALUES (?, ?, ?)`)
    .run('profile-1', 'owner-1', 'Alex')
  sqlite.prepare(`INSERT INTO community_posts (id, author_id, sport, kind, text, created_at, round_id)
    VALUES (?, ?, 'tennis', 'invitation', ?, ?, ?)`)
    .run('post-shared', 'profile-1', 'Kommt vorbei!', now, 'round-tennis')
  sqlite.prepare(`INSERT INTO community_comments (id, post_id, author_id, text, created_at)
    VALUES (?, ?, ?, ?, ?)`)
    .run('comment-1', 'post-shared', 'profile-1', 'Bin dabei', now)

  sqlite.exec('BEGIN')
  try {
    sqlite.exec(migrations[migrationIndex])
    sqlite.exec('COMMIT')
  } catch (error) {
    sqlite.exec('ROLLBACK')
    throw error
  }

  assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), [])
  const plain = (rows) => rows.map((row) => ({ ...row }))
  assert.deepEqual(
    plain(sqlite.prepare('SELECT id, sport FROM pilot_groups ORDER BY id').all()),
    [{ id: 'group-bjj', sport: 'bjj' }, { id: 'group-tennis', sport: 'tennis' }],
  )
  assert.deepEqual(
    plain(sqlite.prepare('SELECT id, group_id FROM pilot_rounds ORDER BY id').all()),
    [{ id: 'round-bjj', group_id: 'group-bjj' }, { id: 'round-tennis', group_id: 'group-tennis' }],
  )
  assert.deepEqual(
    plain(sqlite.prepare('SELECT id, round_id, status FROM pilot_requests').all()),
    [{ id: 'req-1', round_id: 'round-tennis', status: 'accepted' }],
  )
  assert.deepEqual(
    plain(sqlite.prepare('SELECT id, round_id FROM community_posts').all()),
    [{ id: 'post-shared', round_id: 'round-tennis' }],
  )
  assert.deepEqual(
    plain(sqlite.prepare('SELECT id, post_id FROM community_comments').all()),
    [{ id: 'comment-1', post_id: 'post-shared' }],
  )

  for (const sport of ['fussball', 'laufen', 'basketball']) {
    sqlite.prepare(`INSERT INTO pilot_groups (id, owner_hash, title, host_name, sport, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(`group-${sport}`, 'owner-3', `Runde ${sport}`, 'Sam', sport, now)
  }
  assert.throws(
    () => sqlite.prepare(`INSERT INTO pilot_groups (id, owner_hash, title, host_name, sport, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .run('group-invalid', 'owner-3', 'Ungültig', 'Sam', 'schwimmen', now),
    /CHECK constraint failed/,
  )
})

test('apple-app-site-association serves valid Universal Links JSON only when SPORTY_APPLE_TEAM_ID is configured', async () => {
  const worker = createWorker({})

  const unconfigured = await worker.fetch(new Request('https://sporty-app.de/.well-known/apple-app-site-association'), {})
  assert.equal(unconfigured.status, 404)

  const invalid = await worker.fetch(new Request('https://sporty-app.de/.well-known/apple-app-site-association'), {
    SPORTY_APPLE_TEAM_ID: 'invalid',
  })
  assert.equal(invalid.status, 404)

  const valid = await worker.fetch(new Request('https://sporty-app.de/.well-known/apple-app-site-association'), {
    SPORTY_APPLE_TEAM_ID: 'ab12cd34ef',
    SPORTY_AUTH_CUSTOM_ORIGIN: 'https://sporty-app.de',
  })
  assert.equal(valid.status, 200)
  assert.match(valid.headers.get('content-type') || '', /application\/json/)
  const json = await valid.json()
  assert.deepEqual(json, {
    applinks: {
      details: [
        {
          appIDs: ['AB12CD34EF.de.sporty-app.ios'],
          components: [
            { '/': '/r/*', comment: 'Sporty round invitation links' },
          ],
        },
      ],
    },
  })

  const head = await worker.fetch(new Request('https://sporty-app.de/.well-known/apple-app-site-association', { method: 'HEAD' }), {
    SPORTY_APPLE_TEAM_ID: 'AB12CD34EF',
  })
  assert.equal(head.status, 200)
  assert.equal(await head.text(), '')
})
