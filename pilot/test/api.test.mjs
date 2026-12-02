import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { handleApi } from '../server/api.js'

const origin = 'https://sporty.test'
const migration = readFileSync(new URL('../drizzle/0000_pilot.sql', import.meta.url), 'utf8')

function testDatabase(t) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  sqlite.exec('PRAGMA foreign_keys = ON')
  sqlite.exec(migration)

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
