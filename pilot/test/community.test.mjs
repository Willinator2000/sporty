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
  return async (path, method = 'GET', fields, requestOrigin = origin, contentType = 'application/json') => {
    const headers = new Headers()
    if (cookies.size) headers.set('Cookie', [...cookies].map(([key, value]) => `${key}=${value}`).join('; '))
    if (method !== 'GET') headers.set('Origin', requestOrigin)
    if (fields !== undefined) headers.set('Content-Type', contentType)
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
  assert.equal(data.stats.postCount, 1)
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
  const available = tennisFeed + '&rounds=open'
  assert.deepEqual((await stranger('/api/rankings')).data, JSON.parse(readFileSync(new URL('../../shared/rankings.json', import.meta.url))))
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

  assert.deepEqual((await stranger(available)).data.posts, [])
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

  assert.deepEqual((await host(available)).data.posts, [])
  assert.equal((await guest(available)).data.posts[0].round.id, roundId)
  const ask = await guest(round + '/requests', 'POST', { name: 'Spielpartner' })
  assert.equal(ask.status, 201)
  assert.deepEqual((await guest(available)).data.posts, [])
  assert.equal((await guest(tennisFeed)).data.posts[0].round.myStatus, 'pending')
  assert.equal((await stranger(tennisFeed)).data.posts[0].round.myStatus, null)
  const requestId = (await host(round)).data.requests[0].id
  assert.equal((await host(round + '/requests/' + requestId, 'PATCH', { action: 'accept' })).status, 200)
  const linked = (await guest(route + '/posts/' + postId)).data.post.round
  assert.equal(linked.myStatus, 'accepted')
  assert.equal(linked.openSpots, 0)
  assert.deepEqual((await stranger(available)).data.posts, [])
  assert.equal((await host(round + '/cancel', 'POST', {})).status, 200)
  assert.equal((await stranger(tennisFeed)).data.posts[0].round.state, 'cancelled')
  assert.equal((await host(route + '/posts/' + postId, 'DELETE')).status, 200)
  assert.deepEqual((await stranger(tennisFeed)).data.posts, [])
  assert.equal((await host(share, 'POST', {})).status, 409)
  assert.equal((await stranger(round)).status, 200)
})

test('public post comments track counts, require display name to write, enforce validation and cascade on post delete', async (t) => {
  const { env, sqlite } = database(t)
  const author = browser(env)
  const visitor = browser(env)
  const authorId = (await setProfile(author, 'Alex')).data.viewer.id

  const created = await author(route + '/posts', 'POST', {
    sport: 'tennis',
    kind: 'question',
    text: 'Wer spielt morgen Einzel?',
  })
  assert.equal(created.status, 201, JSON.stringify(created.data))
  assert.equal(created.data.post.commentCount, 0)
  const postId = created.data.post.id
  const postPath = `${route}/posts/${postId}`
  const commentsPath = `${postPath}/comments`

  // commentCount starts at 0 across single post, feed, profile, and comments endpoint
  assert.equal((await visitor(postPath)).data.post.commentCount, 0)
  assert.equal((await visitor(route + '/feed')).data.posts[0].commentCount, 0)
  assert.equal((await visitor(`${route}/profiles/${authorId}`)).data.posts[0].commentCount, 0)
  assert.deepEqual((await visitor(commentsPath)).data, { comments: [], commentCount: 0, viewer: null })

  // Anonymous visitor cannot post or delete comments without display name
  assert.equal((await visitor(commentsPath, 'POST', { text: 'Ich bin dabei!' })).status, 403)
  assert.equal((await visitor(`${commentsPath}/${randomUUID()}`, 'DELETE')).status, 403)

  // Validation: bad Origin, non-JSON Content-Type, invalid text, invalid UUIDs, invalid ?limit=
  assert.equal((await author(commentsPath, 'POST', { text: 'Test' }, 'https://other.example')).status, 403)
  assert.equal((await author(commentsPath, 'POST', { text: 'Test' }, origin, 'text/plain')).status, 415)
  for (const invalidText of ['', '   \n\t  ', null, 123, 'x'.repeat(501), 'bad\u0000text']) {
    const rejected = await author(commentsPath, 'POST', { text: invalidText })
    assert.equal(rejected.status, 400, `expected 400 for ${JSON.stringify(invalidText)}`)
  }
  assert.equal((await visitor(`${route}/posts/not-a-uuid/comments`)).status, 404)
  assert.equal((await author(`${route}/posts/not-a-uuid/comments`, 'POST', { text: 'Test' })).status, 404)
  assert.equal((await author(`${route}/posts/${randomUUID()}/comments`, 'POST', { text: 'Test' })).status, 404)
  assert.equal((await visitor(`${route}/posts/${randomUUID()}/comments`)).status, 404)
  assert.equal((await author(`${commentsPath}/not-a-uuid`, 'DELETE')).status, 404)
  assert.equal((await author(`${commentsPath}/${randomUUID()}`, 'DELETE')).status, 404)
  for (const badLimit of ['0', '-1', 'abc', '2.5', '']) {
    assert.equal((await visitor(`${commentsPath}?limit=${encodeURIComponent(badLimit)}`)).status, 400, `limit=${badLimit}`)
  }

  // Visitor sets display name and posts a comment; newlines are normalized and trimmed
  const visitorId = (await setProfile(visitor, 'Kim')).data.viewer.id
  const createdComment = await visitor(commentsPath, 'POST', { text: '  Gerne um 18 Uhr!\r\nAuf Platz 2.  ' })
  assert.equal(createdComment.status, 201, JSON.stringify(createdComment.data))
  assert.equal(createdComment.data.commentCount, 1)
  assert.deepEqual(
    {
      postId: createdComment.data.comment.postId,
      author: createdComment.data.comment.author,
      authorId: createdComment.data.comment.authorId,
      text: createdComment.data.comment.text,
      own: createdComment.data.comment.own,
    },
    {
      postId,
      author: 'Kim',
      authorId: visitorId,
      text: 'Gerne um 18 Uhr!\nAuf Platz 2.',
      own: true,
    },
  )
  assert.equal(typeof createdComment.data.comment.id, 'string')
  assert.equal(typeof createdComment.data.comment.createdAt, 'string')

  // Maximum 500-char comment succeeds
  const maxComment = await author(commentsPath, 'POST', { text: 'a'.repeat(500) })
  assert.equal(maxComment.status, 201)
  assert.equal(maxComment.data.commentCount, 2)

  // Counts match across feed, single post, profile, and comments GET
  assert.equal((await visitor(postPath)).data.post.commentCount, 2)
  assert.equal((await visitor(route + '/feed')).data.posts[0].commentCount, 2)
  assert.equal((await visitor(`${route}/profiles/${authorId}`)).data.posts[0].commentCount, 2)

  const listForAuthor = await author(commentsPath)
  assert.equal(listForAuthor.status, 200)
  assert.equal(listForAuthor.data.commentCount, 2)
  assert.deepEqual(
    listForAuthor.data.comments.map(({ author: name, own }) => ({ name, own })),
    [{ name: 'Kim', own: false }, { name: 'Alex', own: true }],
  )

  // Anonymous observer still sees both comments with own: false
  const observer = browser(env)
  const listForObserver = await observer(commentsPath)
  assert.equal(listForObserver.status, 200)
  assert.equal(listForObserver.data.viewer, null)
  assert.equal(listForObserver.data.commentCount, 2)
  assert.deepEqual(listForObserver.data.comments.map(({ own }) => own), [false, false])

  // Comment on a different post cannot be deleted via this post's URL
  const secondPost = await author(route + '/posts', 'POST', { sport: 'bjj', kind: 'text', text: 'Open Mat' })
  assert.equal((await visitor(`${route}/posts/${secondPost.data.post.id}/comments/${createdComment.data.comment.id}`, 'DELETE')).status, 404)

  // Bad origin on DELETE is rejected; owner deletes comment and counts decrement
  assert.equal((await visitor(`${commentsPath}/${createdComment.data.comment.id}`, 'DELETE', undefined, 'https://other.example')).status, 403)
  const deleted = await visitor(`${commentsPath}/${createdComment.data.comment.id}`, 'DELETE')
  assert.equal(deleted.status, 200)
  assert.deepEqual(deleted.data, { ok: true, commentCount: 1 })
  assert.equal((await visitor(postPath)).data.post.commentCount, 1)
  assert.equal((await visitor(route + '/feed')).data.posts.find((p) => p.id === postId).commentCount, 1)
  assert.equal((await visitor(`${route}/profiles/${authorId}`)).data.posts.find((p) => p.id === postId).commentCount, 1)

  // Deleting the post cascades and removes all remaining community_comments rows for that post
  assert.equal(sqlite.prepare('SELECT count(*) AS total FROM community_comments WHERE post_id = ?').get(postId).total, 1)
  assert.equal((await author(postPath, 'DELETE')).status, 200)
  assert.equal(sqlite.prepare('SELECT count(*) AS total FROM community_comments WHERE post_id = ?').get(postId).total, 0)
  assert.equal((await visitor(commentsPath)).status, 404)
})

test('only the comment author can delete a comment, never another user or the post author', async (t) => {
  const { env } = database(t)
  const postAuthor = browser(env)
  const commenter = browser(env)
  const bystander = browser(env)
  await setProfile(postAuthor, 'Host')
  await setProfile(commenter, 'Gast')
  await setProfile(bystander, 'Dritter')

  const post = (await postAuthor(route + '/posts', 'POST', { sport: 'tennis', kind: 'text', text: 'Match am Sonntag' })).data.post
  const commentsPath = `${route}/posts/${post.id}/comments`
  const comment = (await commenter(commentsPath, 'POST', { text: 'Ich bringe Bälle mit.' })).data.comment
  const commentPath = `${commentsPath}/${comment.id}`

  assert.equal((await postAuthor(commentPath, 'DELETE')).status, 403)
  assert.equal((await bystander(commentPath, 'DELETE')).status, 403)
  assert.equal((await postAuthor(commentsPath)).data.comments.length, 1)
  assert.equal((await commenter(commentPath, 'DELETE')).status, 200)
  assert.equal((await postAuthor(commentsPath)).data.commentCount, 0)
})

test('comment list returns at most the latest 50 comments in chronological order while preserving total commentCount', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-10T10:00:00.000Z') })
  t.after(() => t.mock.timers.reset())

  const { env } = database(t)
  const author = browser(env)
  const second = browser(env)
  const third = browser(env)
  await setProfile(author, 'Alex')
  await setProfile(second, 'Kim')
  await setProfile(third, 'Sam')

  const post = (await author(route + '/posts', 'POST', { sport: 'running', kind: 'text', text: 'Laufrunde' })).data.post
  const commentsPath = `${route}/posts/${post.id}/comments`
  const posters = [author, second, third]
  const total = 55
  for (let index = 1; index <= total; index++) {
    t.mock.timers.tick(1000)
    const poster = posters[(index - 1) % posters.length]
    const created = await poster(commentsPath, 'POST', { text: `Kommentar #${index}` })
    assert.equal(created.status, 201, JSON.stringify(created.data))
    assert.equal(created.data.commentCount, index)
  }

  const bounded = await author(commentsPath)
  assert.equal(bounded.status, 200)
  assert.equal(bounded.data.commentCount, total)
  assert.equal(bounded.data.comments.length, 50)
  assert.equal(bounded.data.comments[0].text, 'Kommentar #6')
  assert.equal(bounded.data.comments[49].text, 'Kommentar #55')

  const limited = await author(`${commentsPath}?limit=5`)
  assert.equal(limited.status, 200)
  assert.equal(limited.data.commentCount, total)
  assert.deepEqual(
    limited.data.comments.map((entry) => entry.text),
    ['Kommentar #51', 'Kommentar #52', 'Kommentar #53', 'Kommentar #54', 'Kommentar #55'],
  )

  const clamped = await author(`${commentsPath}?limit=200`)
  assert.equal(clamped.status, 200)
  assert.equal(clamped.data.commentCount, total)
  assert.equal(clamped.data.comments.length, 50)
  assert.equal((await author(`${route}/posts/${post.id}`)).data.post.commentCount, total)
  assert.equal((await author(route + '/feed')).data.posts[0].commentCount, total)
})

test('comment lists and comment counts enforce identical post and commenter blocking rules in both directions', async (t) => {
  const { env } = database(t)
  const postAuthor = browser(env)
  const bob = browser(env)
  const carol = browser(env)
  const viewer = browser(env)
  const postAuthorId = (await setProfile(postAuthor, 'Alice')).data.viewer.id
  const bobId = (await setProfile(bob, 'Bob')).data.viewer.id
  const carolId = (await setProfile(carol, 'Carol')).data.viewer.id
  const viewerId = (await setProfile(viewer, 'Dave')).data.viewer.id

  const post = (await postAuthor(route + '/posts', 'POST', { sport: 'padel', kind: 'text', text: 'Padel heute Abend' })).data.post
  const postPath = `${route}/posts/${post.id}`
  const commentsPath = `${postPath}/comments`
  const bobComment = (await bob(commentsPath, 'POST', { text: 'Bob kommt mit.' })).data.comment
  const carolComment = (await carol(commentsPath, 'POST', { text: 'Carol auch!' })).data.comment
  const viewerComment = (await viewer(commentsPath, 'POST', { text: 'Dave ebenfalls.' })).data.comment

  // Baseline: viewer sees all 3 comments
  assert.equal((await viewer(commentsPath)).data.commentCount, 3)

  // Third-party commenter blocked by viewer: list and count exclude Bob everywhere for viewer, while postAuthor still sees 3
  assert.equal((await viewer(route + '/blocks', 'POST', { profileId: bobId, blocked: true })).status, 200)
  const afterViewerBlocksBob = await viewer(commentsPath)
  assert.equal(afterViewerBlocksBob.status, 200)
  assert.equal(afterViewerBlocksBob.data.commentCount, 2)
  assert.deepEqual(afterViewerBlocksBob.data.comments.map((c) => c.id), [carolComment.id, viewerComment.id])
  assert.equal((await viewer(postPath)).data.post.commentCount, 2)
  assert.equal((await viewer(route + '/feed')).data.posts[0].commentCount, 2)
  assert.equal((await viewer(`${route}/profiles/${postAuthorId}`)).data.posts[0].commentCount, 2)
  assert.equal((await postAuthor(commentsPath)).data.commentCount, 3)

  // Unblock Bob; third-party commenter (Carol) blocks viewer: list and count exclude Carol everywhere for viewer
  assert.equal((await viewer(route + '/blocks', 'POST', { profileId: bobId, blocked: false })).status, 200)
  assert.equal((await carol(route + '/blocks', 'POST', { profileId: viewerId, blocked: true })).status, 200)
  const afterCarolBlocksViewer = await viewer(commentsPath)
  assert.equal(afterCarolBlocksViewer.status, 200)
  assert.equal(afterCarolBlocksViewer.data.commentCount, 2)
  assert.deepEqual(afterCarolBlocksViewer.data.comments.map((c) => c.id), [bobComment.id, viewerComment.id])
  assert.equal((await viewer(postPath)).data.post.commentCount, 2)
  assert.equal((await viewer(route + '/feed')).data.posts[0].commentCount, 2)
  assert.equal((await viewer(`${route}/profiles/${postAuthorId}`)).data.posts[0].commentCount, 2)
  assert.equal((await carol(route + '/blocks', 'POST', { profileId: viewerId, blocked: false })).status, 200)

  // Post author blocks viewer: GET/POST/DELETE comments on the post all return 404 for viewer (even for viewer's own comment)
  assert.equal((await postAuthor(route + '/blocks', 'POST', { profileId: viewerId, blocked: true })).status, 200)
  assert.equal((await viewer(commentsPath)).status, 404)
  assert.equal((await viewer(commentsPath, 'POST', { text: 'Noch da?' })).status, 404)
  assert.equal((await viewer(`${commentsPath}/${viewerComment.id}`, 'DELETE')).status, 404)
  assert.equal((await postAuthor(route + '/blocks', 'POST', { profileId: viewerId, blocked: false })).status, 200)

  // Viewer blocks post author: GET/POST/DELETE comments on the post all return 404 for viewer
  assert.equal((await viewer(route + '/blocks', 'POST', { profileId: postAuthorId, blocked: true })).status, 200)
  assert.equal((await viewer(commentsPath)).status, 404)
  assert.equal((await viewer(commentsPath, 'POST', { text: 'Blockiert?' })).status, 404)
  assert.equal((await viewer(`${commentsPath}/${viewerComment.id}`, 'DELETE')).status, 404)
  assert.equal((await viewer(route + '/blocks', 'POST', { profileId: postAuthorId, blocked: false })).status, 200)
  assert.equal((await viewer(commentsPath)).data.commentCount, 3)
})

test('followers are persistent, directional, idempotent and removed both ways on block', async (t) => {
  const { env, sqlite } = database(t)
  const { sessions: [a, second] } = addAccount(sqlite, env, 'apple', 2)
  const b = browser(env)
  const guest = browser(env)
  const alice = (await setProfile(a, 'Alice')).data.viewer.id
  const bob = (await setProfile(b, 'Bob')).data.viewer.id
  const follow = (user, id, following = true) => user(route + '/follows/' + id, 'POST', { following })
  const stats = async (user, id) => (await user(route + '/profiles/' + id)).data.stats
  assert.equal((await follow(guest, bob)).status, 403)
  assert.equal((await follow(a, alice)).status, 400)
  assert.equal((await follow(a, bob, 'false')).status, 400)
  assert.equal((await follow(a, randomUUID())).status, 404)
  assert.equal((await a(route + '/follows/' + bob, 'POST', { following: true }, 'https://foreign.example')).status, 403)
  assert.equal((await follow(a, bob)).data.stats.isFollowing, true)
  assert.equal((await follow(a, bob)).data.stats.followerCount, 1)
  assert.equal((await stats(second, bob)).isFollowing, true)
  assert.equal((await stats(guest, bob)).isFollowing, false)
  assert.equal((await stats(second, alice)).followingCount, 1)
  assert.equal((await stats(second, alice)).followerCount, 0)
  assert.equal((await follow(second, bob, false)).data.stats.followerCount, 0)
  await follow(a, bob)
  await follow(b, alice)
  await b(route + '/blocks', 'POST', { profileId: alice, blocked: true })
  assert.equal((await follow(a, bob)).status, 404)
  assert.equal((await follow(b, alice)).status, 404)
  assert.equal((await stats(a, alice)).followingCount, 0)
  assert.equal((await stats(a, alice)).followerCount, 0)
  assert.equal((await stats(b, bob)).postCount, 0)
})
