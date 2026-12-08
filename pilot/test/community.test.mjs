import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { handleApi } from '../server/api.js'

const origin = 'https://sporty.test'
const route = '/api/community'
const hash = (value) => createHash('sha256').update(value).digest('hex')
const jpeg = '/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAACKADAAQAAAABAAAACAAAAAD/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9sAQwACAgICAgIDAgIDBQMDAwUGBQUFBQYIBgYGBgYICggICAgICAoKCgoKCgoKDAwMDAwMDg4ODg4PDw8PDw8P/9sAQwECAgIEBAQHBAQHEAsJCxAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQ/90ABAAB/9oADAMBAAIRAxEAPwD42B8ct4xPGqx/tArrf/Ty2qPqHn/hAsflH3+73jf5PpL/AI2r/wDU2f8AkGj/AJyrf9zZ/wC0q/ojrFIdz//Z'

function database(t) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  sqlite.exec('PRAGMA foreign_keys = ON')
  const journal = JSON.parse(readFileSync(new URL('../../drizzle/meta/_journal.json', import.meta.url), 'utf8'))
  for (const migration of journal.entries) {
    sqlite.exec(readFileSync(new URL(`../../drizzle/${migration.tag}.sql`, import.meta.url), 'utf8'))
  }
  const DB = {
    prepare(sql) {
      return {
        bind(...args) {
          const query = sqlite.prepare(sql)
          return {
            async all() { return { results: query.all(...args) } },
            async first() { return query.get(...args) ?? null },
            async run() { return { meta: query.run(...args) } },
          }
        },
      }
    },
    async batch(statements) {
      sqlite.exec('BEGIN')
      try {
        const results = []
        for (const statement of statements) results.push(await statement.run())
        sqlite.exec('COMMIT')
        return results
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
  }
  return { env: { DB }, sqlite }
}

function browser(env, initialCookie) {
  const cookies = new Map(initialCookie ? [initialCookie.split('=')] : [])
  return async (path, method = 'GET', fields, requestOrigin = origin) => {
    const headers = new Headers()
    if (cookies.size) headers.set('Cookie', [...cookies].map(([key, value]) => `${key}=${value}`).join('; '))
    if (method !== 'GET') headers.set('Origin', requestOrigin)
    if (fields !== undefined) headers.set('Content-Type', 'application/json')
    const response = await handleApi(new Request(origin + path, { method, headers, body: JSON.stringify(fields) }), env)
    for (const entry of response.headers.getSetCookie()) {
      const [key, value] = entry.split(';', 1)[0].split('=')
      cookies.set(key, value)
    }
    return {
      status: response.status,
      headers: response.headers,
      data: response.headers.get('Content-Type')?.startsWith('image/')
        ? new Uint8Array(await response.arrayBuffer())
        : await response.json(),
    }
  }
}

async function setProfile(useBrowser, name) {
  const response = await useBrowser(route + '/profile', 'POST', { name })
  assert.equal(response.status, 200, JSON.stringify(response.data))
  assert.equal(response.data.viewer.name, name)
  return response
}

function addAccount(sqlite, env, provider, sessionCount = 1) {
  const accountId = randomUUID()
  sqlite.prepare('INSERT INTO sporty_accounts (id, provider, subject_hash) VALUES (?, ?, ?)')
    .run(accountId, provider, hash('test-provider-subject-' + accountId))
  const sessions = Array.from({ length: sessionCount }, () => {
    const token = randomBytes(32).toString('hex')
    sqlite.prepare('INSERT INTO sporty_account_sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)')
      .run(hash(token), accountId, Math.floor(Date.now() / 1000) + 3600)
    return browser(env, '__Host-sporty_account=' + token)
  })
  return { accountId, sessions }
}

test('real posts and idempotent likes are shared and only the owner can delete', async (t) => {
  const { env } = database(t)
  const host = browser(env)
  const guest = browser(env)
  assert.deepEqual((await guest(route + '/feed')).data, { posts: [], viewer: null })
  assert.equal((await guest(route + '/posts', 'POST', { sport: 'tennis', kind: 'text', text: 'Hallo' })).status, 403)
  const hostProfile = await setProfile(host, 'Alex')
  assert.match(hostProfile.headers.get('Set-Cookie'), /HttpOnly; SameSite=Lax; Secure/)
  const visitorProfile = await setProfile(guest, 'Kim')
  assert.notEqual(hostProfile.data.viewer.id, visitorProfile.data.viewer.id)

  const create = await host(route + '/posts', 'POST', { sport: 'tennis', kind: 'question', text: 'Doppel am Samstag?' })
  assert.equal(create.status, 201, JSON.stringify(create.data))
  assert.equal(create.data.post.own, true)
  const href = route + '/posts/' + create.data.post.id
  assert.deepEqual((await guest(route + '/feed?sport=bjj')).data.posts, [])
  const combined = (await guest(route + '/feed?sport=bjj&sport=tennis')).data.posts
  assert.equal(combined[0].id, create.data.post.id)
  assert.equal(combined[0].own, false)

  assert.equal((await guest(href + '/like', 'PATCH', { liked: true }, 'https://other.example')).status, 403)
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.deepEqual((await guest(href + '/like', 'PATCH', { liked: true })).data, { likes: 1, liked: true })
  }
  assert.equal((await host(href)).data.post.likes, 1)
  assert.equal((await host(href)).data.post.liked, false)
  assert.equal((await guest(href, 'DELETE')).status, 403)
  assert.equal((await guest(href + '/like', 'PATCH', { liked: false })).data.likes, 0)
  assert.equal((await host(href, 'DELETE', undefined, 'https://other.example')).status, 403)
  assert.deepEqual((await host(href, 'DELETE')).data, { ok: true })
  assert.equal((await guest(href)).status, 404)
})

test('JPEG media is shared separately from feed JSON and removed with its post', async (t) => {
  const { env, sqlite } = database(t)
  const host = browser(env)
  const guest = browser(env)
  await setProfile(host, 'Alex')
  const fields = { sport: 'custom:Beach Übung', kind: 'photo', text: '' }
  const malformed = await host(route + '/posts', 'POST', { ...fields, image: 'data:image/jpeg;base64,AAAA' })
  assert.equal(malformed.status, 400)
  const create = await host(route + '/posts', 'POST', { ...fields, image: 'data:image/jpeg;base64,' + jpeg })
  assert.equal(create.status, 201, JSON.stringify(create.data))
  const feed = await guest(route + '/feed?sport=' + encodeURIComponent(fields.sport))
  const post = feed.data.posts[0]
  assert.equal(post.mediaUrl, create.data.post.mediaUrl)
  assert.equal('image' in post, false)
  const media = await guest(post.mediaUrl)
  assert.equal(media.headers.get('Content-Type'), 'image/jpeg')
  assert.equal(media.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(Buffer.from(media.data), Buffer.from(jpeg, 'base64'))
  assert.equal((await host(post.mediaUrl.replace('/image', ''), 'DELETE')).status, 200)
  assert.equal((await guest(post.mediaUrl)).status, 404)
  assert.equal(sqlite.prepare('SELECT count(*) AS total FROM community_post_images').get().total, 0)
})

test('message contents are scoped to participants and blocks remove contact in both directions', async (t) => {
  const { env, sqlite } = database(t)
  const alex = browser(env)
  const kim = browser(env)
  const other = browser(env)
  const alexId = (await setProfile(alex, 'Alex')).data.viewer.id
  const kimId = (await setProfile(kim, 'Kim')).data.viewer.id
  const pathname = route + '/messages'
  assert.deepEqual((await other(`${pathname}?with=${alexId}`)).data, {
    viewer: null, peer: { id: alexId, name: 'Alex' }, messages: [],
  })

  const text = 'Spielst du am Wochenende?'
  const send = await alex(pathname, 'POST', { recipientId: kimId, text })
  assert.equal(send.status, 201)
  const kimThread = await kim(`${pathname}?with=${alexId}`)
  assert.deepEqual(kimThread.data.messages.map(({ text, own }) => ({ text, own })), [{ text, own: false }])
  assert.deepEqual((await kim(pathname)).data.conversations.map(({ id, name, text }) => ({ id, name, text })), [
    { id: alexId, name: 'Alex', text },
  ])
  await setProfile(other, 'Morgan')
  assert.deepEqual((await other(pathname)).data.conversations, [])
  assert.deepEqual((await other(`${pathname}?with=${alexId}`)).data.messages, [])

  const post = (await alex(route + '/posts', 'POST', { sport: 'bjj', kind: 'text', text: 'Open Mat am Samstag' })).data.post
  assert.equal((await kim(`${route}/posts/${post.id}/report`, 'POST', { reason: 'spam' })).status, 200)
  assert.equal(sqlite.prepare('SELECT count(*) AS total FROM community_reports').get().total, 1)
  assert.equal((await kim(route + '/blocks', 'POST', { profileId: alexId, blocked: true })).status, 200)
  assert.deepEqual((await kim(route + '/feed')).data.posts, [])
  assert.deepEqual((await kim(pathname)).data.conversations, [])
  assert.equal((await alex(pathname, 'POST', { recipientId: kimId, text })).status, 404)
  assert.equal((await kim(`${pathname}?with=${alexId}`)).status, 404)
  assert.equal((await kim(route + '/blocks', 'POST', { profileId: alexId, blocked: false })).status, 200)
  assert.equal((await kim(`${pathname}?with=${alexId}`)).data.messages[0].text, text)
})

test('two sessions of one authenticated account share a pseudonym without publishing provider details', async (t) => {
  const { env, sqlite } = database(t)
  const { accountId, sessions: [first, second] } = addAccount(sqlite, env, 'google', 2)
  const guest = browser(env)
  assert.equal((await first(route + '/feed')).data.viewer, null)
  const profile = await setProfile(first, 'Courtloop')
  assert.equal(profile.headers.get('Set-Cookie'), null)
  assert.deepEqual((await second(route + '/feed')).data.viewer, profile.data.viewer)
  const post = await second(route + '/posts', 'POST', { sport: 'tennis', kind: 'text', text: 'Gleicher Account' })
  assert.equal(post.status, 201)
  assert.equal((await first(route + '/feed')).data.posts[0].own, true)
  const publicFeed = await guest(route + '/feed')
  assert.equal(publicFeed.data.posts[0].author, 'Courtloop')
  assert.equal(JSON.stringify(publicFeed.data).includes(accountId), false)
  assert.equal(JSON.stringify(publicFeed.data).includes('google'), false)
})

test('only configured Google moderators can award another account an official trophy', async (t) => {
  const { env, sqlite } = database(t)
  const { accountId, sessions: [athlete, athleteOnSecondDevice] } = addAccount(sqlite, env, 'google', 2)
  const { accountId: judgeId, sessions: [judge] } = addAccount(sqlite, env, 'google')
  const { accountId: appleId, sessions: [appleAccount] } = addAccount(sqlite, env, 'apple')
  const guest = browser(env)
  const achievements = '/api/achievements'
  const claims = achievements + '/claims'
  const request = { badgeId: 'ibjjf-pans-gi-2026', source: 'https://ibjjf.com/events/3061/results' }
  env.SPORTY_MODERATOR_ACCOUNT_IDS = `${judgeId}, ${appleId}`

  assert.deepEqual((await guest(achievements)).data, { claims: [], reviewer: false })
  assert.equal((await guest(claims, 'POST', request)).status, 401)
  const judgeBefore = await judge(achievements)
  assert.deepEqual(judgeBefore.data, { claims: [], showcase: [], reviewer: true, submissions: [] })
  assert.equal((await appleAccount(achievements)).data.reviewer, false)
  assert.equal((await athlete(claims, 'POST', { ...request, source: 'https://ibjjf.com.example.com/results' })).status, 400)
  assert.equal((await athlete(claims, 'POST', { ...request, source: 'http://ibjjf.com/events/3061/results' })).status, 400)
  assert.equal((await athlete(claims, 'POST', request, 'https://different.example')).status, 403)

  await setProfile(athlete, 'MatCrew')
  const claimed = await athlete(claims, 'POST', { ...request, status: 'approved' })
  assert.equal(claimed.status, 201, JSON.stringify(claimed.data))
  assert.equal(claimed.data.claim.status, 'pending')
  const claimPath = claims + '/' + claimed.data.claim.id
  assert.deepEqual((await athleteOnSecondDevice(achievements)).data.claims, [claimed.data.claim])
  assert.equal((await athlete(claimPath, 'PATCH', { decision: 'approved' })).status, 403)
  assert.equal((await appleAccount(claimPath, 'PATCH', { decision: 'approved' })).status, 403)

  env.SPORTY_MODERATOR_ACCOUNT_IDS = `${judgeId}, ${appleId}, ${accountId}`
  assert.equal((await athlete(claimPath, 'PATCH', { decision: 'approved' })).status, 409)
  assert.deepEqual((await athlete(achievements)).data.submissions, [])
  const review = await judge(achievements)
  assert.deepEqual(review.data.submissions, [{ ...claimed.data.claim, displayName: 'MatCrew' }])
  assert.equal(JSON.stringify(review.data).includes(accountId), false)
  assert.equal((await judge(claimPath, 'PATCH', { decision: 'approved' })).data.claim.status, 'approved')
  assert.deepEqual((await judge(achievements)).data.submissions, [])
  assert.equal((await athleteOnSecondDevice(achievements)).data.claims[0].status, 'approved')
  assert.equal((await judge(claimPath, 'PATCH', { decision: 'rejected' })).status, 409)
})

test('repeating a pending trophy request is idempotent and a rejected claim needs fresh review', async (t) => {
  const { env, sqlite } = database(t)
  const { sessions: [member] } = addAccount(sqlite, env, 'google')
  const { accountId: judgeId, sessions: [judge] } = addAccount(sqlite, env, 'google')
  env.SPORTY_MODERATOR_ACCOUNT_IDS = judgeId
  const claims = '/api/achievements/claims'
  const details = { badgeId: 'custom:Beach Übung:result', source: 'https://example.com/results' }
  const response = await member(claims, 'POST', details)
  assert.equal(response.status, 201)
  const { claim } = response.data
  assert.deepEqual((await member(claims, 'POST', details)).data, { claim })
  assert.equal((await member(claims, 'POST', { ...details, source: 'https://example.com/other' })).status, 409)
  assert.equal((await judge(`${claims}/${claim.id}`, 'PATCH', { decision: 'rejected' })).data.claim.status, 'rejected')
  const replacement = await member(claims, 'POST', { ...details, source: 'https://example.com/updated-results' })
  assert.notEqual(replacement.data.claim.id, claim.id)
  assert.equal(replacement.data.claim.status, 'pending')
  assert.equal((await judge(`${claims}/${claim.id}`, 'PATCH', { decision: 'approved' })).status, 409)
  assert.deepEqual((await member('/api/achievements')).data.claims, [replacement.data.claim])
})

test('only the owner can present their approved trophies and the public profile withholds review data', async (t) => {
  const { env, sqlite } = database(t)
  const { accountId, sessions: [owner, secondDevice] } = addAccount(sqlite, env, 'google', 2)
  const { accountId: judgeId, sessions: [judge] } = addAccount(sqlite, env, 'google')
  const { sessions: [other] } = addAccount(sqlite, env, 'google')
  env.SPORTY_MODERATOR_ACCOUNT_IDS = judgeId
  const anonymous = browser(env)
  const { data: { viewer } } = await setProfile(owner, 'Beispielprofil')
  const path = route + '/profiles/' + viewer.id
  const showcase = '/api/achievements/showcase'
  const claims = '/api/achievements/claims'
  const first = { badgeId: 'wimbledon-men-2026', source: 'https://www.wimbledon.com/en_GB/example-confirmed-result' }
  const second = { badgeId: 'us-women-2026', source: 'https://www.usopen.org/en_US/example-confirmed-result' }
  const ownPost = (await owner(route + '/posts', 'POST', { kind: 'text', sport: 'tennis', text: 'Heute am Netz trainiert.' })).data.post
  const request = { badges: [first.badgeId] }
  assert.equal((await anonymous(showcase, 'PUT', request)).status, 401)
  assert.equal((await owner(claims, 'POST', { ...first, source: second.source })).status, 400)
  for (const [index, fields] of [first, second].entries()) {
    const submission = await owner(claims, 'POST', fields)
    assert.equal(submission.status, 201)
    assert.equal((await owner(showcase, 'PUT', { badges: [fields.badgeId] })).status, 400)
    if (index === 0) {
      assert.equal((await judge(claims + '/' + submission.data.claim.id, 'PATCH', { decision: 'approved' })).status, 200)
    }
  }
  assert.equal((await other(showcase, 'PUT', request)).status, 400)
  assert.equal((await owner(showcase, 'PUT', { badges: [first.badgeId, first.badgeId] })).status, 400)
  assert.equal((await owner(showcase, 'PUT', { badges: [first.badgeId, ' ' + first.badgeId] })).status, 400)
  assert.equal((await owner(showcase, 'PUT', request, 'https://foreign.example')).status, 403)
  assert.equal((await owner(showcase, 'PUT', request)).status, 200)
  assert.deepEqual((await secondDevice('/api/achievements')).data.showcase, request.badges)
  const { data } = await anonymous(path)
  assert.deepEqual(data.profile, { ...viewer, showcase: request.badges })
  assert.equal(data.posts[0].id, ownPost.id)
  assert.ok(!JSON.stringify(data).includes(first.source))
  assert.ok(!JSON.stringify(data).includes(accountId))
  const { data: { viewer: otherViewer } } = await setProfile(other, 'Weiteres Profil')
  await owner(route + '/blocks', 'POST', { profileId: otherViewer.id, blocked: true })
  assert.equal((await other(path)).status, 404)
  assert.equal((await secondDevice(showcase, 'PUT', { badges: [] })).status, 200)
  assert.deepEqual((await anonymous(path)).data.profile.showcase, [])
})

test('only a host can explicitly share a round and the feed reflects the existing participation', async (t) => {
  const { env } = database(t)
  const host = browser(env)
  const guest = browser(env)
  const stranger = browser(env)
  const tennisFeed = route + '/feed?sport=tennis'
  const created = await host('/api/groups', 'POST', {
    title: 'Tennis am Samstag', hostName: 'Alex', sport: 'tennis',
    startsAt: new Date(Date.now() + 86400000).toISOString(),
    durationMinutes: 60, venue: 'Testplatz', address: 'Teststraße 1',
    level: 'Anfänger', capacity: 1, costCents: 0,
  })
  assert.equal(created.status, 201)
  const { roundId } = created.data
  const round = '/api/rounds/' + roundId
  const share = route + '/rounds/' + roundId + '/share'

  assert.equal((await stranger(round)).status, 200)
  assert.deepEqual((await stranger(tennisFeed)).data.posts, [])
  assert.equal((await guest(share, 'POST', {})).status, 404)
  assert.equal((await host(share, 'POST', {}, 'https://other.example')).status, 403)

  const shared = await host(share, 'POST', {})
  assert.equal(shared.status, 200)
  const { postId } = shared.data
  assert.equal((await host(share, 'POST', {})).data.postId, postId)
  assert.equal((await host(round)).data.feedPostId, postId)
  assert.equal(Object.hasOwn((await guest(round)).data, 'feedPostId'), false)
  assert.deepEqual((await stranger(route + '/feed?sport=bjj')).data.posts, [])
  const { posts } = (await stranger(tennisFeed)).data
  assert.equal(posts.length, 1)
  assert.equal(posts[0].author, 'Alex')
  assert.deepEqual(posts[0].round, {
    id: roundId, title: 'Tennis am Samstag', startsAt: (await stranger(round)).data.round.startsAt,
    venue: 'Testplatz', state: 'scheduled', upcoming: true, openSpots: 1, isHost: false, myStatus: null,
  })
  assert.equal((await host(tennisFeed)).data.posts[0].round.isHost, true)

  const ask = await guest(round + '/requests', 'POST', { name: 'Spielpartner' })
  assert.equal(ask.status, 201)
  assert.equal((await guest(tennisFeed)).data.posts[0].round.myStatus, 'pending')
  assert.equal((await stranger(tennisFeed)).data.posts[0].round.myStatus, null)
  const requestId = (await host(round)).data.requests[0].id
  assert.equal((await host(round + '/requests/' + requestId, 'PATCH', { action: 'accept' })).status, 200)
  const linked = (await guest(route + '/posts/' + postId)).data.post.round
  assert.equal(linked.myStatus, 'accepted')
  assert.equal(linked.openSpots, 0)
  assert.equal((await host(round + '/cancel', 'POST', {})).status, 200)
  assert.equal((await stranger(tennisFeed)).data.posts[0].round.state, 'cancelled')
  assert.equal((await host(route + '/posts/' + postId, 'DELETE')).status, 200)
  assert.deepEqual((await stranger(tennisFeed)).data.posts, [])
  assert.equal((await host(share, 'POST', {})).status, 409)
  assert.equal((await stranger(round)).status, 200)
})
