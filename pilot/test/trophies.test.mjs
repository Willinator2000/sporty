import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { handleApi } from '../server/api.js'
import {
  HISTORICAL_MAX_YEAR,
  HISTORICAL_MIN_YEAR,
  WORLD_CUP_YEARS,
  competitionsForSport,
  editionForYear,
  historicalCatalog,
  historicalCompetitions,
  historicalSports,
  officialTrophies,
  validateHistoricalCatalog,
} from '../../src/officialTrophies.ts'
import { TROPHY_SHAPES, createTrophyScene } from '../../src/trophyScene.ts'
import {
  MILESTONE_DEFINITIONS,
  MILESTONE_STORAGE_KEY,
  evaluateUserMilestones,
  loadMilestoneRecords,
  readUserActivitySnapshot,
  resolveMilestoneScope,
  saveMilestoneRecords,
  syncUserMilestones,
} from '../../src/userMilestones.ts'

const TROPHIES_JSON_PATH = new URL('../../shared/trophies.json', import.meta.url)
const TROPHY_SCENE_PATH = new URL('../../src/trophyScene.ts', import.meta.url)
const TROPHY_VIEWER_PATH = new URL('../../src/TrophyViewer.tsx', import.meta.url)
const DRIZZLE_JOURNAL_PATH = new URL('../../drizzle/meta/_journal.json', import.meta.url)

const CORE_SPORTS = ['tennis', 'bjj', 'fussball', 'laufen', 'basketball']
const REQUIRED_COMPETITION_IDS = [
  // Tennis (8)
  'ao-men',
  'ao-women',
  'rg-men',
  'rg-women',
  'wimbledon-men',
  'wimbledon-women',
  'us-men',
  'us-women',
  // Fußball (3)
  'world-cup',
  'ucl',
  'bundesliga',
  // Basketball (2)
  'nba',
  'bbl',
  // BJJ (2)
  'ibjjf-worlds-men',
  'ibjjf-worlds-women',
  // Laufen (2)
  'berlin-marathon-men',
  'berlin-marathon-women',
]
const VALID_STATUSES = new Set(['awarded', 'cancelled', 'no-edition', 'pending', 'unverified'])
const EXPECTED_LEGACY_SHAPES = ['cup', 'shield', 'medal', 'atp-finals', 'pan-medal']
const EXPECTED_OFFICIAL_SHAPES = [
  'ao-men',
  'ao-women',
  'rg-men',
  'rg-women',
  'wimbledon-men',
  'wimbledon-women',
  'us-men',
  'us-women',
  'world-cup',
  'ucl',
  'meisterschale',
  'larry-obrien',
  'ibjjf-medal',
  'marathon-medal',
]
const EXPECTED_GAMIFICATION_SHAPES = ['gamification-medal', 'host-trophy', 'certificate']

const ORIGIN = 'https://sporty.test'
const hash = (value) => createHash('sha256').update(value).digest('hex')

function readCatalogFixture() {
  return JSON.parse(readFileSync(TROPHIES_JSON_PATH, 'utf8'))
}

function assertMatchesHost(reference, host, context) {
  assert.equal(typeof host, 'string', `${context}: host must be a string`)
  assert.ok(host.trim().length > 0 && host.includes('.'), `${context}: invalid host "${host}"`)
  assert.equal(typeof reference, 'string', `${context}: reference must be a string`)
  assert.ok(reference.startsWith('https://'), `${context}: reference must start with https:// (${reference})`)
  const parsed = new URL(reference)
  assert.equal(parsed.protocol, 'https:', `${context}: protocol must be https:`)
  assert.equal(parsed.username, '', `${context}: reference must not embed username`)
  assert.equal(parsed.password, '', `${context}: reference must not embed password`)
  const hostname = parsed.hostname.toLowerCase()
  const canonicalHost = host.toLowerCase()
  assert.ok(
    hostname === canonicalHost || hostname.endsWith('.' + canonicalHost),
    `${context}: reference hostname "${hostname}" does not match host "${canonicalHost}"`,
  )
}

function createTestDb(t) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  sqlite.exec('PRAGMA foreign_keys = ON')
  const journal = JSON.parse(readFileSync(DRIZZLE_JOURNAL_PATH, 'utf8'))
  for (const entry of journal.entries) {
    sqlite.exec(readFileSync(new URL(`../../drizzle/${entry.tag}.sql`, import.meta.url), 'utf8'))
  }
  const DB = {
    prepare(sql) {
      return {
        bind(...args) {
          const query = sqlite.prepare(sql)
          return {
            async all() {
              return { results: query.all(...args) }
            },
            async first() {
              return query.get(...args) ?? null
            },
            async run() {
              return { meta: query.run(...args) }
            },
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

function createBrowserClient(env, initialCookie) {
  const cookies = new Map(initialCookie ? [initialCookie.split('=')] : [])
  return async (path, method = 'GET', body, requestOrigin = ORIGIN) => {
    const headers = new Headers()
    if (cookies.size) {
      headers.set('Cookie', [...cookies].map(([key, value]) => `${key}=${value}`).join('; '))
    }
    if (method !== 'GET') headers.set('Origin', requestOrigin)
    if (body !== undefined) headers.set('Content-Type', 'application/json')
    const response = await handleApi(
      new Request(ORIGIN + path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env,
    )
    for (const entry of response.headers.getSetCookie()) {
      const [key, value] = entry.split(';', 1)[0].split('=')
      cookies.set(key, value)
    }
    return { status: response.status, data: await response.json() }
  }
}

function createGoogleAccount(sqlite, env) {
  const accountId = randomUUID()
  sqlite.prepare('INSERT INTO sporty_accounts (id, provider, subject_hash) VALUES (?, ?, ?)')
    .run(accountId, 'google', hash('trophies-test-' + accountId))
  const token = randomBytes(32).toString('hex')
  sqlite.prepare('INSERT INTO sporty_account_sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)')
    .run(hash(token), accountId, Math.floor(Date.now() / 1000) + 3600)
  return {
    accountId,
    client: createBrowserClient(env, '__Host-sporty_account=' + token),
  }
}

// ---------------------------------------------------------------------------
// 1. Historical Catalog Schema & Integrity (shared/trophies.json & officialTrophies.ts)
// ---------------------------------------------------------------------------

test('shared/trophies.json covers all 5 core sports, 17 required competitions, and 27 contiguous years (2000-2026)', () => {
  const raw = readCatalogFixture()
  assert.equal(raw.schemaVersion, 1)
  assert.equal(raw.minYear, 2000)
  assert.equal(raw.maxYear, 2026)
  assert.equal(HISTORICAL_MIN_YEAR, 2000)
  assert.equal(HISTORICAL_MAX_YEAR, 2026)

  assert.deepEqual([...historicalSports], CORE_SPORTS)
  assert.equal(historicalCatalog.competitions.length, historicalCompetitions.length)
  assert.equal(raw.competitions.length, REQUIRED_COMPETITION_IDS.length)

  const byId = new Map(historicalCompetitions.map((comp) => [comp.id, comp]))
  assert.equal(byId.size, REQUIRED_COMPETITION_IDS.length, 'competition IDs must be unique')

  for (const requiredId of REQUIRED_COMPETITION_IDS) {
    assert.ok(byId.has(requiredId), `missing required competition: ${requiredId}`)
  }

  for (const sport of CORE_SPORTS) {
    const sportComps = competitionsForSport(sport)
    assert.ok(sportComps.length >= 2, `expected >= 2 competitions for ${sport}, got ${sportComps.length}`)
  }
  assert.equal(competitionsForSport('tennis').length, 8)
  assert.equal(competitionsForSport('fussball').length, 3)
  assert.equal(competitionsForSport('basketball').length, 2)
  assert.equal(competitionsForSport('bjj').length, 2)
  assert.equal(competitionsForSport('laufen').length, 2)

  const shapeSet = new Set(TROPHY_SHAPES)
  for (const comp of historicalCompetitions) {
    assert.ok(CORE_SPORTS.includes(comp.sport), `unexpected sport ${comp.sport} on ${comp.id}`)
    assert.ok(shapeSet.has(comp.shape), `competition ${comp.id} uses unsupported shape "${comp.shape}"`)
    assert.ok(comp.title.trim().length > 0, `empty title on ${comp.id}`)
    assert.ok(comp.division.trim().length > 0, `empty division on ${comp.id}`)
    assert.ok(comp.original.trim().length > 0, `empty original trophy name on ${comp.id}`)
    assert.ok(comp.source.trim().length > 0, `empty source on ${comp.id}`)
    assertMatchesHost(comp.reference, comp.host, `competition[${comp.id}]`)

    assert.equal(comp.editions.length, 27, `${comp.id} must have 27 editions (2000..2026)`)
    comp.editions.forEach((edition, idx) => {
      const expectedYear = 2000 + idx
      assert.equal(edition.year, expectedYear, `${comp.id}: expected year ${expectedYear}, got ${edition.year}`)
      assert.ok(VALID_STATUSES.has(edition.status), `${comp.id}[${expectedYear}]: invalid status ${edition.status}`)
      assert.ok(edition.source.trim().length > 0, `${comp.id}[${expectedYear}]: empty source`)
      assertMatchesHost(edition.reference, edition.host, `${comp.id}[${expectedYear}]`)

      if (edition.status === 'awarded') {
        assert.equal(typeof edition.winner, 'string', `${comp.id}[${expectedYear}]: awarded winner must be string`)
        assert.ok(edition.winner.trim().length > 0, `${comp.id}[${expectedYear}]: awarded winner must be non-empty`)
      } else {
        assert.equal(edition.winner, null, `${comp.id}[${expectedYear}]: non-awarded winner must be null`)
        assert.equal(typeof edition.note, 'string', `${comp.id}[${expectedYear}]: non-awarded must have German note`)
        assert.ok(edition.note.trim().length > 0, `${comp.id}[${expectedYear}]: note must be non-empty`)
      }
    })
  }
})

test('historical catalog accurately represents 2020 COVID-19 cancellations, World Cup quadrennial cycle, and IBJJF Women history', () => {
  // 2020 cancellations
  for (const id of [
    'wimbledon-men',
    'wimbledon-women',
    'ibjjf-worlds-men',
    'ibjjf-worlds-women',
    'berlin-marathon-men',
    'berlin-marathon-women',
  ]) {
    const edition2020 = editionForYear(id, 2020)
    assert.ok(edition2020, `missing 2020 edition for ${id}`)
    assert.equal(edition2020.status, 'cancelled', `${id} 2020 must be cancelled`)
    assert.equal(edition2020.winner, null, `${id} 2020 must have winner: null`)
    assert.match(edition2020.note ?? '', /2020|COVID-19|abgesagt/i, `${id} 2020 note must explain cancellation`)
  }

  // FIFA World Cup quadrennial cadence across 2000..2026
  for (let year = 2000; year <= 2026; year++) {
    const edition = editionForYear('world-cup', year)
    assert.ok(edition, `missing world-cup edition for ${year}`)
    if (WORLD_CUP_YEARS.has(year)) {
      assert.notEqual(edition.status, 'no-edition', `world-cup ${year} is a tournament year`)
    } else {
      assert.equal(edition.status, 'no-edition', `world-cup ${year} must be no-edition`)
      assert.equal(edition.winner, null, `world-cup ${year} must have winner: null`)
      assert.ok((edition.note ?? '').trim().length > 0)
    }
  }
  assert.equal(editionForYear('world-cup', 2002)?.winner, 'Brasilien')
  assert.equal(editionForYear('world-cup', 2014)?.winner, 'Deutschland')

  // IBJJF Worlds Women Absolute introduced in 2007 => 2000..2006 are no-edition
  for (let year = 2000; year <= 2006; year++) {
    const edition = editionForYear('ibjjf-worlds-women', year)
    assert.ok(edition, `missing ibjjf-worlds-women edition for ${year}`)
    assert.equal(edition.status, 'no-edition', `ibjjf-worlds-women ${year} must be no-edition`)
    assert.equal(edition.winner, null)
  }
  const ibjjfWomen2007 = editionForYear('ibjjf-worlds-women', 2007)
  assert.equal(ibjjfWomen2007?.status, 'awarded')
  assert.ok((ibjjfWomen2007?.winner ?? '').length > 0)

  // Missing competition/year lookup returns undefined cleanly
  assert.equal(editionForYear('does-not-exist', 2024), undefined)
  assert.equal(editionForYear('ucl', 1999), undefined)
})

test('validateHistoricalCatalog rejects tampered editions, fabricated winners, mismatched hosts, duplicate years, and invalid shapes', () => {
  assert.throws(() => validateHistoricalCatalog(null))
  assert.throws(() => validateHistoricalCatalog({ ...readCatalogFixture(), schemaVersion: 2 }))
  assert.throws(() => validateHistoricalCatalog({ ...readCatalogFixture(), minYear: 1999 }))

  // Fabricated winner on cancelled / no-edition / pending / unverified edition
  for (const badStatus of ['cancelled', 'no-edition', 'pending', 'unverified']) {
    const doc = readCatalogFixture()
    const wim = doc.competitions.find((c) => c.id === 'wimbledon-men')
    const ed = wim.editions.find((e) => e.year === 2020)
    ed.status = badStatus
    ed.winner = 'Fake Champion'
    ed.note = 'Testnotiz'
    assert.throws(
      () => validateHistoricalCatalog(doc),
      new RegExp(`winner|${badStatus}`, 'i'),
      `expected rejection when status=${badStatus} has non-null winner`,
    )
  }

  // Non-awarded edition missing German note
  {
    const doc = readCatalogFixture()
    const wim = doc.competitions.find((c) => c.id === 'wimbledon-men')
    const ed = wim.editions.find((e) => e.year === 2020)
    delete ed.note
    assert.throws(() => validateHistoricalCatalog(doc), /note/i)
  }

  // Awarded edition with blank winner
  {
    const doc = readCatalogFixture()
    const ucl = doc.competitions.find((c) => c.id === 'ucl')
    ucl.editions.find((e) => e.year === 2024).winner = '   '
    assert.throws(() => validateHistoricalCatalog(doc), /winner/i)
  }

  // Mismatched host / reference URL and non-HTTPS / credentialed URLs
  for (const badRef of [
    'http://www.wimbledon.com/en_GB/trophies',
    'https://user:pass@www.wimbledon.com/en_GB/trophies',
    'https://wimbledon.com.evil.example/trophies',
    'https://evil-wimbledon.com/trophies',
    'not-a-url',
  ]) {
    const doc = readCatalogFixture()
    doc.competitions.find((c) => c.id === 'wimbledon-men').reference = badRef
    assert.throws(() => validateHistoricalCatalog(doc), `expected rejection for competition reference: ${badRef}`)

    const docEd = readCatalogFixture()
    docEd.competitions.find((c) => c.id === 'wimbledon-men').editions[0].reference = badRef
    assert.throws(() => validateHistoricalCatalog(docEd), `expected rejection for edition reference: ${badRef}`)
  }

  // Duplicate year & missing year
  {
    const doc = readCatalogFixture()
    const ucl = doc.competitions.find((c) => c.id === 'ucl')
    ucl.editions[1] = { ...ucl.editions[0] }
    assert.throws(() => validateHistoricalCatalog(doc), /doppeltes Jahr|erwartet Jahr/i)
  }
  {
    const doc = readCatalogFixture()
    const ucl = doc.competitions.find((c) => c.id === 'ucl')
    ucl.editions.pop()
    assert.throws(() => validateHistoricalCatalog(doc), /27 Jahre/i)
  }

  // Invalid shape
  {
    const doc = readCatalogFixture()
    doc.competitions.find((c) => c.id === 'ucl').shape = 'unknown-trophy-shape'
    assert.throws(() => validateHistoricalCatalog(doc), /shape/i)
  }

  // Non-no-edition on non-World-Cup year & no-edition on World Cup year
  {
    const doc = readCatalogFixture()
    const wc = doc.competitions.find((c) => c.id === 'world-cup')
    const y2024 = wc.editions.find((e) => e.year === 2024)
    y2024.status = 'awarded'
    y2024.winner = 'Niemand'
    assert.throws(() => validateHistoricalCatalog(doc), /no-edition/i)
  }
  {
    const doc = readCatalogFixture()
    const wc = doc.competitions.find((c) => c.id === 'world-cup')
    const y2022 = wc.editions.find((e) => e.year === 2022)
    y2022.status = 'no-edition'
    y2022.winner = null
    y2022.note = 'Falsch'
    assert.throws(() => validateHistoricalCatalog(doc), /no-edition/i)
  }

  // Missing required core sport
  {
    const doc = readCatalogFixture()
    doc.competitions = doc.competitions.filter((c) => c.sport !== 'laufen')
    assert.throws(() => validateHistoricalCatalog(doc), /laufen/i)
  }

  // Duplicate competition ID
  {
    const doc = readCatalogFixture()
    doc.competitions.push({ ...doc.competitions[0] })
    assert.throws(() => validateHistoricalCatalog(doc), /Doppelte Wettbewerbs-ID/i)
  }
})

// ---------------------------------------------------------------------------
// 2. Strict Separation from Server-Moderated Official Trophy Grants
// ---------------------------------------------------------------------------

test('officialTrophies preserves all 9 moderated official trophy definitions with valid shapes and hosts', () => {
  const expected = [
    { id: 'ao-men-2026', sport: 'tennis', shape: 'ao-men', host: 'ausopen.com' },
    { id: 'ao-women-2026', sport: 'tennis', shape: 'ao-women', host: 'ausopen.com' },
    { id: 'rg-men-2026', sport: 'tennis', shape: 'rg-men', host: 'rolandgarros.com' },
    { id: 'rg-women-2026', sport: 'tennis', shape: 'rg-women', host: 'rolandgarros.com' },
    { id: 'wimbledon-men-2026', sport: 'tennis', shape: 'wimbledon-men', host: 'wimbledon.com' },
    { id: 'wimbledon-women-2026', sport: 'tennis', shape: 'wimbledon-women', host: 'wimbledon.com' },
    { id: 'us-men-2026', sport: 'tennis', shape: 'us-men', host: 'usopen.org' },
    { id: 'us-women-2026', sport: 'tennis', shape: 'us-women', host: 'usopen.org' },
    { id: 'world-cup-2026', sport: 'fussball', shape: 'world-cup', host: 'fifa.com' },
  ]
  assert.equal(officialTrophies.length, expected.length)

  const shapeSet = new Set(TROPHY_SHAPES)
  for (let i = 0; i < expected.length; i++) {
    const actual = officialTrophies[i]
    assert.equal(actual.id, expected[i].id)
    assert.equal(actual.sport, expected[i].sport)
    assert.equal(actual.shape, expected[i].shape)
    assert.equal(actual.host, expected[i].host)
    assert.ok(shapeSet.has(actual.shape))
    assert.ok(actual.title.trim().length > 0)
    assert.ok(actual.division.trim().length > 0)
    assert.ok(actual.original.trim().length > 0)
    assert.ok(actual.source.trim().length > 0)
    assertMatchesHost(actual.reference, actual.host, `officialTrophies[${actual.id}]`)
  }
})

test('historical catalog IDs and milestone IDs are rejected by /api/achievements/claims and never write to claims or showcase tables', async (t) => {
  const { env, sqlite } = createTestDb(t)
  const { client } = createGoogleAccount(sqlite, env)

  const forbiddenAttempts = [
    { badgeId: 'ucl', source: 'https://www.uefa.com/uefachampionsleague/' },
    { badgeId: 'bundesliga', source: 'https://www.bundesliga.com/de/bundesliga' },
    { badgeId: 'nba', source: 'https://www.nba.com/history' },
    { badgeId: 'bbl', source: 'https://www.easycredit-bbl.de/' },
    { badgeId: 'ao-men', source: 'https://ausopen.com/results' },
    { badgeId: 'wimbledon-men', source: 'https://www.wimbledon.com/en_GB/trophies' },
    { badgeId: 'ibjjf-worlds-men', source: 'https://ibjjf.com/results' },
    { badgeId: 'berlin-marathon-men', source: 'https://www.bmw-berlin-marathon.com/ergebnisse/' },
    { badgeId: 'world-cup', source: 'https://www.fifa.com/tournaments/mens/worldcup' },
    { badgeId: 'milestone:first-round', source: 'https://example.com/round' },
    { badgeId: 'milestone:host-cup', source: 'https://example.com/host' },
    { badgeId: 'milestone:cert-activity', source: 'https://example.com/cert' },
    { badgeId: 'milestone:regular-5', source: 'https://example.com/regular' },
  ]

  for (const payload of forbiddenAttempts) {
    const claimRes = await client('/api/achievements/claims', 'POST', payload)
    assert.equal(claimRes.status, 400, `expected HTTP 400 for forbidden claim badgeId "${payload.badgeId}", got ${claimRes.status}`)

    const showcaseRes = await client('/api/achievements/showcase', 'PUT', { badges: [payload.badgeId] })
    assert.equal(showcaseRes.status, 400, `expected HTTP 400 for forbidden showcase badgeId "${payload.badgeId}", got ${showcaseRes.status}`)
  }

  const claimsCount = sqlite.prepare('SELECT count(*) AS total FROM sporty_achievement_claims').get().total
  const showcaseCount = sqlite.prepare('SELECT count(*) AS total FROM sporty_trophy_showcase').get().total
  assert.equal(claimsCount, 0, 'rejected historical/milestone claims must never persist in sporty_achievement_claims')
  assert.equal(showcaseCount, 0, 'rejected historical/milestone showcase updates must never persist in sporty_trophy_showcase')
})

// ---------------------------------------------------------------------------
// 3. WebGL Fallback & 3D Shape Coverage Check
// ---------------------------------------------------------------------------

test('TROPHY_SHAPES includes all 14 official, 3 gamification, and 5 legacy shapes', () => {
  const allExpected = [
    ...EXPECTED_LEGACY_SHAPES,
    ...EXPECTED_OFFICIAL_SHAPES,
    ...EXPECTED_GAMIFICATION_SHAPES,
  ]
  assert.equal(TROPHY_SHAPES.length, 22)
  assert.equal(new Set(TROPHY_SHAPES).size, 22)
  for (const shape of allExpected) {
    assert.ok(TROPHY_SHAPES.includes(shape), `TROPHY_SHAPES missing expected shape: ${shape}`)
  }
})

test('createTrophyScene returns null safely without DOM globals or console errors when WebGL is unavailable across all 22 shapes', (t) => {
  const loggedErrors = []
  t.mock.method(console, 'error', (...args) => loggedErrors.push(args))
  t.mock.method(console, 'warn', (...args) => loggedErrors.push(args))

  const nullContextCanvas = { getContext: () => null }
  const throwingCanvas = {
    getContext: () => {
      throw new Error('WebGL disabled by policy')
    },
  }
  const finishes = [undefined, 'chrome', 'gold', 'silver', 'bronze', 'platinum', 'rose-gold', 'chrome-gold']

  for (const shape of TROPHY_SHAPES) {
    for (const finish of finishes) {
      assert.equal(
        createTrophyScene(nullContextCanvas, shape, finish, ['Sporty', 'Test']),
        null,
        `createTrophyScene should return null for shape=${shape}, finish=${finish}`,
      )
    }
    assert.equal(
      createTrophyScene(throwingCanvas, shape),
      null,
      `createTrophyScene should catch getContext errors and return null for shape=${shape}`,
    )
  }

  assert.equal(loggedErrors.length, 0, `createTrophyScene fallback must not emit console errors/warnings: ${JSON.stringify(loggedErrors)}`)
})

test('TrophyViewer.tsx and trophyScene.ts cover every shape in TROPHY_SHAPES with scoped SVG fallbacks and no external trophy image paths', () => {
  const sceneSource = readFileSync(TROPHY_SCENE_PATH, 'utf8')
  const viewerSource = readFileSync(TROPHY_VIEWER_PATH, 'utf8')

  for (const shape of TROPHY_SHAPES) {
    assert.ok(
      viewerSource.includes(`case '${shape}'`),
      `src/TrophyViewer.tsx missing explicit SVG fallback branch for "${shape}"`,
    )
    if (!['cup', 'shield', 'medal'].includes(shape)) {
      assert.ok(
        sceneSource.includes(`case '${shape}'`),
        `src/trophyScene.ts missing explicit 3D geometry case for "${shape}"`,
      )
    }
  }

  // Scoped gradient IDs via React.useId() + mutual exclusion accessibility
  assert.match(viewerSource, /\buseId\(\)/, 'TrophyImage should scope SVG <defs> IDs with useId()')
  assert.doesNotMatch(viewerSource, /\/images\/trophy-/, 'TrophyImage must render inline SVG rather than requesting external /images/trophy-*.webp files')
  assert.match(viewerSource, /sp-trophy-fallback-stage/, 'TrophyViewer must include interactive fallback stage')
  assert.match(viewerSource, /webglcontextlost/, 'TrophyViewer must handle webglcontextlost gracefully')
  assert.match(viewerSource, /Interaktive Metall-Ansicht:/, 'TrophyViewer fallback must expose German ARIA label')
})

// ---------------------------------------------------------------------------
// 4. Deterministic User Milestones, Sticky Unlocks, Idempotency & Persistence
// ---------------------------------------------------------------------------

function createMockStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null
    },
    setItem(key, value) {
      data.set(key, String(value))
    },
    removeItem(key) {
      data.delete(key)
    },
    dump() {
      return Object.fromEntries(data.entries())
    },
  }
}

function emptyActivity(overrides = {}) {
  return {
    sports: [],
    levels: {},
    city: 'Berlin',
    hostedRoundsCount: 0,
    activeRequestsCount: 0,
    totalRoundsCount: 0,
    publishedPostsCount: 0,
    savedPostsCount: 0,
    completedTrainingCount: 0,
    bookingsCount: 0,
    ...overrides,
  }
}

test('userMilestones: empty activity unlocks 0 awards and reports accurate 0 / N progress', () => {
  const storage = createMockStorage()
  const snapshot = readUserActivitySnapshot({ shared: false, sports: [], levels: {}, city: 'Berlin', storage })
  assert.deepEqual(snapshot, emptyActivity())

  const { milestones, records, newlyUnlockedIds } = evaluateUserMilestones(snapshot, {}, {
    nowIso: '2026-12-11T01:00:00.000Z',
    recipientName: 'Alex Morgan',
    sportLabel: 'Tennis',
  })

  assert.equal(milestones.length, MILESTONE_DEFINITIONS.length)
  assert.equal(milestones.length, 11)
  assert.equal(new Set(milestones.map((m) => m.id)).size, milestones.length, 'milestone IDs must be unique')
  assert.deepEqual(newlyUnlockedIds, [])
  assert.deepEqual(records, {})

  const categories = new Set(milestones.map((m) => m.category))
  assert.deepEqual([...categories].sort(), ['certificate', 'medal', 'trophy'])

  for (const item of milestones) {
    assert.equal(item.unlocked, false, `${item.id} should be locked on empty activity`)
    assert.equal(item.earnedAt, undefined)
    assert.equal(item.current, 0, `${item.id} current should be 0`)
    assert.ok(item.target >= 1, `${item.id} target must be >= 1`)
    assert.equal(item.recipientName, 'Alex Morgan')
    assert.equal(item.sportLabel, 'Tennis')
    assert.ok(item.unlockAction.trim().length > 0)
  }
})

test('userMilestones: sample:true training entries are ignored and real done entries are deduplicated by id', () => {
  const storage = createMockStorage({
    'sporty.training.v1': JSON.stringify([
      { id: 'sample-1', sample: true, status: 'done' },
      { id: 'sample-2', sample: true, status: 'done' },
      { id: 'sample-3', sample: true, status: 'done' },
      { id: 'real-planned', sample: false, status: 'planned' },
      { id: 'real-1', status: 'done' },
      { id: 'real-1', status: 'done' }, // duplicate ID must not double count
    ]),
  })

  const snap1 = readUserActivitySnapshot({ shared: false, sports: ['tennis'], storage })
  assert.equal(snap1.completedTrainingCount, 1)
  const eval1 = evaluateUserMilestones(snap1, {}, { nowIso: '2026-12-11T01:00:00.000Z' })
  const training3Before = eval1.milestones.find((m) => m.id === 'milestone:training-3')
  assert.equal(training3Before.unlocked, false)
  assert.equal(training3Before.current, 1)
  assert.equal(training3Before.target, 3)

  // Add 2 more real completed entries => 3 total => unlocks training-3
  storage.setItem('sporty.training.v1', JSON.stringify([
    { id: 'sample-1', sample: true, status: 'done' },
    { id: 'real-1', status: 'done' },
    { id: 'real-2', status: 'done' },
    { id: 'real-3', status: 'done' },
  ]))
  const snap3 = readUserActivitySnapshot({ shared: false, sports: ['tennis'], storage })
  assert.equal(snap3.completedTrainingCount, 3)
  const eval3 = evaluateUserMilestones(snap3, eval1.records, { nowIso: '2026-12-11T02:00:00.000Z' })
  assert.ok(eval3.newlyUnlockedIds.includes('milestone:training-3'))
  assert.equal(eval3.milestones.find((m) => m.id === 'milestone:training-3').unlocked, true)
  assert.equal(eval3.milestones.find((m) => m.id === 'milestone:training-10').unlocked, false)

  // 10 real completed entries => unlocks training-10
  const tenEntries = Array.from({ length: 10 }, (_, idx) => ({ id: `real-${idx + 1}`, status: 'done' }))
  storage.setItem('sporty.training.v1', JSON.stringify(tenEntries))
  const snap10 = readUserActivitySnapshot({ shared: false, sports: ['tennis'], storage })
  assert.equal(snap10.completedTrainingCount, 10)
  const eval10 = evaluateUserMilestones(snap10, eval3.records, { nowIso: '2026-12-11T03:00:00.000Z' })
  assert.ok(eval10.newlyUnlockedIds.includes('milestone:training-10'))
})

test('userMilestones: deterministic unlocks for rounds, host cup, multi-sport, community voice, and all 3 certificates', () => {
  // Hosting 1 round + level unlocks first-round, host-cup, and cert-activity
  const hostedSnap = emptyActivity({
    sports: ['tennis'],
    levels: { tennis: 'Mittel' },
    hostedRoundsCount: 1,
    totalRoundsCount: 1,
  })
  const hostedEval = evaluateUserMilestones(hostedSnap, {}, { nowIso: '2026-12-11T04:00:00.000Z' })
  const hostedUnlocked = new Set(hostedEval.milestones.filter((m) => m.unlocked).map((m) => m.id))
  assert.deepEqual([...hostedUnlocked].sort(), [
    'milestone:cert-activity',
    'milestone:first-round',
    'milestone:host-cup',
  ])

  // Level alone without activity does NOT unlock cert-activity
  const levelOnly = evaluateUserMilestones(emptyActivity({ sports: ['tennis'], levels: { tennis: 'Mittel' } }), {})
  assert.equal(levelOnly.milestones.find((m) => m.id === 'milestone:cert-activity').unlocked, false)

  // Activity alone without level does NOT unlock cert-activity
  const activityOnly = evaluateUserMilestones(emptyActivity({ sports: ['tennis'], totalRoundsCount: 1 }), {})
  assert.equal(activityOnly.milestones.find((m) => m.id === 'milestone:cert-activity').unlocked, false)

  // 3+ sports + 1 post + 3/5/10 rounds + explorer city title
  const fullSnap = emptyActivity({
    sports: ['tennis', 'bjj', 'laufen'],
    levels: { tennis: 'Fortgeschritten' },
    city: 'Berlin',
    hostedRoundsCount: 2,
    activeRequestsCount: 8,
    totalRoundsCount: 10,
    publishedPostsCount: 1,
    savedPostsCount: 1,
    completedTrainingCount: 10,
    bookingsCount: 1,
  })
  const fullEval = evaluateUserMilestones(fullSnap, {}, { nowIso: '2026-12-11T05:00:00.000Z' })
  for (const m of fullEval.milestones) {
    assert.equal(m.unlocked, true, `expected ${m.id} to be unlocked`)
  }
  assert.equal(fullEval.milestones.find((m) => m.id === 'milestone:cert-explorer').title, 'Berlin-Entdecker-Zertifikat')

  const munichEval = evaluateUserMilestones({ ...fullSnap, city: 'München' }, {})
  assert.equal(munichEval.milestones.find((m) => m.id === 'milestone:cert-explorer').title, 'München-Entdecker-Zertifikat')

  // Verify shared & local snapshot reading for rounds & posts
  const localStorageMock = createMockStorage({
    'sporty:community-matches-v1': JSON.stringify({
      matches: [{ id: 'm1', own: true }, { id: 'm2', own: false }],
      participation: { m2: 'joined', m3: 'pending' },
    }),
    'sporty:community-posts-v1': JSON.stringify([
      { id: 'p1', own: true },
      { id: 'p2', own: false },
    ]),
    'sporty:community-saved-v1': JSON.stringify(['p2', 'p2']),
    'sporty.discover.bookings': JSON.stringify([{ code: 'b1', placeId: 'v1', day: 'Mo', time: '18:00' }]),
  })
  const localSnap = readUserActivitySnapshot({ shared: false, sports: ['tennis'], storage: localStorageMock })
  assert.equal(localSnap.hostedRoundsCount, 1)
  assert.equal(localSnap.activeRequestsCount, 2)
  assert.equal(localSnap.totalRoundsCount, 3)
  assert.equal(localSnap.publishedPostsCount, 1)
  assert.equal(localSnap.savedPostsCount, 1)
  assert.equal(localSnap.bookingsCount, 1)

  const sharedSnap = readUserActivitySnapshot({
    shared: true,
    sports: ['tennis', 'bjj'],
    dashboard: {
      groups: [{ id: 'g1' }, { id: 'g1' }],
      requests: [
        { roundId: 'r1', status: 'accepted' },
        { roundId: 'r2', status: 'pending' },
        { roundId: 'r3', status: 'declined' },
      ],
    },
    sharedPosts: [{ id: 'sp1' }, { id: 'sp1' }],
    storage: localStorageMock,
  })
  assert.equal(sharedSnap.hostedRoundsCount, 1)
  assert.equal(sharedSnap.activeRequestsCount, 2)
  assert.equal(sharedSnap.totalRoundsCount, 3)
  assert.equal(sharedSnap.publishedPostsCount, 1)
})

test('userMilestones: sticky unlocks preserve earnedAt on zeroed/loading activity and stay strictly idempotent', () => {
  const firstTime = '2026-12-10T10:00:00.000Z'
  const secondTime = '2026-12-11T12:00:00.000Z'

  const first = evaluateUserMilestones(
    emptyActivity({ sports: ['tennis'], hostedRoundsCount: 1, totalRoundsCount: 1 }),
    {},
    { nowIso: firstTime },
  )
  assert.deepEqual(first.newlyUnlockedIds.sort(), ['milestone:first-round', 'milestone:host-cup'])

  // Repeat identical evaluation => no newlyUnlockedIds, zero duplicate milestone entries, exact earnedAt preserved
  const repeat = evaluateUserMilestones(
    emptyActivity({ sports: ['tennis'], hostedRoundsCount: 1, totalRoundsCount: 1 }),
    first.records,
    { nowIso: secondTime },
  )
  assert.deepEqual(repeat.newlyUnlockedIds, [])
  assert.deepEqual(repeat.records, first.records)
  assert.equal(new Set(repeat.milestones.map((m) => m.id)).size, repeat.milestones.length)

  // Async loading / transient zeroed activity MUST keep unlocked: true and original earnedAt
  const whileLoading = evaluateUserMilestones(emptyActivity(), repeat.records, { nowIso: secondTime })
  assert.deepEqual(whileLoading.newlyUnlockedIds, [])
  for (const id of ['milestone:first-round', 'milestone:host-cup']) {
    const milestone = whileLoading.milestones.find((m) => m.id === id)
    assert.equal(milestone.unlocked, true, `${id} must remain sticky unlocked during loading`)
    assert.equal(milestone.earnedAt, firstTime, `${id} must preserve original earnedAt`)
    assert.ok(milestone.current >= milestone.target)
  }
})

test('userMilestones: localStorage persistence across reloads, scope isolation, reset, and storage-error safety', () => {
  const storage = createMockStorage()
  const accountScope = resolveMilestoneScope({ accountId: 'acc-1', shared: true })
  const otherAccountScope = resolveMilestoneScope({ accountId: 'acc-2', shared: true })
  const guestScope = resolveMilestoneScope({ shared: true })
  const localScope = resolveMilestoneScope({ shared: false })

  assert.equal(accountScope, 'account:acc-1')
  assert.equal(guestScope, 'shared-guest')
  assert.equal(localScope, 'local')

  // First unlock in account:acc-1
  const run1 = syncUserMilestones(
    accountScope,
    emptyActivity({ sports: ['tennis'], hostedRoundsCount: 1, totalRoundsCount: 1 }),
    { nowIso: '2026-12-10T09:00:00.000Z', storage },
  )
  assert.deepEqual(run1.newlyUnlockedIds.sort(), ['milestone:first-round', 'milestone:host-cup'])
  assert.ok(storage.getItem(MILESTONE_STORAGE_KEY), 'milestones must persist under sporty.milestones.v1')

  // Simulated reload: fresh loadMilestoneRecords + syncUserMilestones
  const reloadedRecords = loadMilestoneRecords(accountScope, storage)
  assert.equal(reloadedRecords['milestone:first-round']?.earnedAt, '2026-12-10T09:00:00.000Z')
  assert.equal(reloadedRecords['milestone:host-cup']?.earnedAt, '2026-12-10T09:00:00.000Z')

  const run2 = syncUserMilestones(
    accountScope,
    emptyActivity({ sports: ['tennis'], hostedRoundsCount: 1, totalRoundsCount: 1 }),
    { nowIso: '2026-12-11T09:00:00.000Z', storage },
  )
  assert.deepEqual(run2.newlyUnlockedIds, [])
  assert.equal(run2.milestones.find((m) => m.id === 'milestone:first-round').earnedAt, '2026-12-10T09:00:00.000Z')

  // Scope isolation: acc-2 and local start empty
  assert.deepEqual(loadMilestoneRecords(otherAccountScope, storage), {})
  assert.deepEqual(loadMilestoneRecords(localScope, storage), {})

  // Reset cleanly when storage key is cleared
  storage.removeItem(MILESTONE_STORAGE_KEY)
  assert.deepEqual(loadMilestoneRecords(accountScope, storage), {})

  // Restricted / throwing storage does not crash evaluation or saving
  const brokenStorage = {
    getItem() {
      return '{corrupted json'
    },
    setItem() {
      throw new Error('QuotaExceededError')
    },
  }
  assert.deepEqual(loadMilestoneRecords(accountScope, brokenStorage), {})
  const savedInMemory = saveMilestoneRecords(accountScope, run1.records, brokenStorage)
  assert.equal(savedInMemory.scopes[accountScope]['milestone:host-cup'].earnedAt, '2026-12-10T09:00:00.000Z')
  const syncedInMemory = syncUserMilestones(
    accountScope,
    emptyActivity({ sports: ['tennis'], hostedRoundsCount: 1, totalRoundsCount: 1 }),
    { nowIso: '2026-12-11T10:00:00.000Z', storage: brokenStorage },
  )
  assert.equal(syncedInMemory.milestones.find((m) => m.id === 'milestone:host-cup').unlocked, true)
})

// ---------------------------------------------------------------------------
// 5. Post-Repair Regression Tests (NaN Safety, QuotaExceeded & Bevel Geometry)
// ---------------------------------------------------------------------------

test('userMilestones: evaluateUserMilestones handles NaN activity counts cleanly with finite 0 progress', () => {
  const nanSnapshot = {
    sports: [],
    levels: { tennis: 'Mittel' },
    city: 'Berlin',
    hostedRoundsCount: Number.NaN,
    activeRequestsCount: Number.NaN,
    totalRoundsCount: Number.NaN,
    publishedPostsCount: Number.NaN,
    savedPostsCount: Number.NaN,
    completedTrainingCount: Number.NaN,
    bookingsCount: Number.NaN,
  }

  const result = evaluateUserMilestones(nanSnapshot, {}, { nowIso: '2026-12-11T12:00:00.000Z' })
  assert.deepEqual(result.newlyUnlockedIds, [])
  for (const milestone of result.milestones) {
    assert.equal(milestone.unlocked, false, `${milestone.id} should stay locked when counts are NaN`)
    assert.equal(Number.isFinite(milestone.current), true, `${milestone.id}.current must be finite`)
    assert.equal(milestone.current, 0, `${milestone.id}.current should normalize NaN to 0`)
  }
})

test('userMilestones: saveMilestoneRecords under QuotaExceededError does not throw and keeps evaluation deterministic', () => {
  const quotaErr = Object.assign(new Error('QuotaExceededError: storage full'), { name: 'QuotaExceededError' })
  const quotaStorage = {
    getItem() {
      return null
    },
    setItem() {
      throw quotaErr
    },
  }
  const scope = resolveMilestoneScope({ shared: false })
  const activity = emptyActivity({ sports: ['tennis'], hostedRoundsCount: 1, totalRoundsCount: 1 })

  const first = evaluateUserMilestones(activity, {}, { nowIso: '2026-12-11T13:00:00.000Z' })
  assert.doesNotThrow(() => saveMilestoneRecords(scope, first.records, quotaStorage))

  const repeat = evaluateUserMilestones(activity, first.records, { nowIso: '2026-12-11T13:05:00.000Z' })
  assert.deepEqual(repeat.newlyUnlockedIds, [])
  assert.deepEqual(repeat.records, first.records)
})

function captureSceneTriangles(shape, finish) {
  let uploaded = null
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    ARRAY_BUFFER: 5,
    STATIC_DRAW: 6,
    TEXTURE_2D: 7,
    TEXTURE_MIN_FILTER: 8,
    TEXTURE_MAG_FILTER: 9,
    TEXTURE_WRAP_S: 10,
    TEXTURE_WRAP_T: 11,
    LINEAR: 12,
    CLAMP_TO_EDGE: 13,
    RGBA: 14,
    UNSIGNED_BYTE: 15,
    FLOAT: 16,
    DEPTH_TEST: 17,
    COLOR_BUFFER_BIT: 18,
    DEPTH_BUFFER_BIT: 19,
    createShader: () => ({}),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => true,
    deleteShader: () => {},
    createProgram: () => ({}),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => true,
    deleteProgram: () => {},
    createBuffer: () => ({}),
    bindBuffer: () => {},
    bufferData: (_target, data) => { uploaded = new Float32Array(data) },
    deleteBuffer: () => {},
    createTexture: () => ({}),
    bindTexture: () => {},
    texParameteri: () => {},
    texImage2D: () => {},
    deleteTexture: () => {},
    getUniformLocation: () => ({}),
    getAttribLocation: () => 0,
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    useProgram: () => {},
    uniform3f: () => {},
    uniform2f: () => {},
    uniform1f: () => {},
    enable: () => {},
    clearColor: () => {},
    isContextLost: () => false,
    viewport: () => {},
    clear: () => {},
    drawArrays: () => {},
  }
  const scene = createTrophyScene({ clientWidth: 320, clientHeight: 320, getContext: () => gl }, shape, finish)
  assert.ok(scene, `expected mocked WebGL scene for ${shape}`)
  assert.ok(uploaded && uploaded.length > 0 && uploaded.length % 21 === 0, `${shape}: expected triangle vertex buffer`)
  scene.dispose()

  const triangles = []
  for (let i = 0; i < uploaded.length; i += 21) {
    triangles.push([
      { x: uploaded[i], y: uploaded[i + 1], z: uploaded[i + 2], finish: uploaded[i + 6] },
      { x: uploaded[i + 7], y: uploaded[i + 8], z: uploaded[i + 9], finish: uploaded[i + 13] },
      { x: uploaded[i + 14], y: uploaded[i + 15], z: uploaded[i + 16], finish: uploaded[i + 20] },
    ])
  }
  return triangles
}

test('trophyScene: off-center beveled and disk elements on certificate, marathon-medal, and host-trophy do not fan stray triangles to x=0', () => {
  // 1. certificate: lower-right seal disk & ribbon tails cluster around x ≈ 0.50; vertical borders stay local
  const certTris = captureSceneTriangles('certificate', 'chrome-gold')
  const burgundyTris = certTris.filter((tri) => Math.round(tri[0].finish) === 9)
  assert.ok(burgundyTris.length > 0, 'certificate must include burgundy seal ribbon tails')
  for (const tri of burgundyTris) {
    for (const v of tri) {
      assert.ok(v.x >= 0.35 && v.x <= 0.65, `certificate ribbon vertex drifted to x=${v.x} (stray fan to x=0)`)
    }
  }
  const frontSealTris = certTris.filter((tri) =>
    tri.every((v) => v.z > 0.133 && v.y > -0.40 && v.y < -0.05),
  )
  assert.ok(frontSealTris.length >= 32, 'certificate must include lower-right seal disk and star')
  for (const tri of frontSealTris) {
    for (const v of tri) {
      assert.ok(v.x >= 0.34 && v.x <= 0.66, `certificate seal vertex drifted to x=${v.x} (expected around x=0.50)`)
    }
  }
  const verticalBorderTris = certTris.filter((tri) => tri.some((v) => Math.abs(v.x) >= 0.68 && Math.abs(v.y) < 0.40))
  assert.ok(verticalBorderTris.length > 0, 'certificate must include left/right border bars')
  for (const tri of verticalBorderTris) {
    const xs = tri.map((v) => v.x)
    assert.ok(Math.max(...xs) - Math.min(...xs) < 0.12, `certificate vertical border bar fanned across x: ${JSON.stringify(xs)}`)
  }

  // 2. marathon-medal: burgundy ribbon trims stay strictly off-axis (|x| >= 0.08) and Brandenburg Gate pillars keep local X spans
  const marathonTris = captureSceneTriangles('marathon-medal', 'platinum')
  const ribbonTrimTris = marathonTris.filter((tri) => Math.round(tri[0].finish) === 9)
  assert.ok(ribbonTrimTris.length > 0)
  for (const tri of ribbonTrimTris) {
    const xs = tri.map((v) => v.x)
    assert.ok(xs.every((x) => x <= -0.08) || xs.every((x) => x >= 0.08), `marathon-medal ribbon trim fanned toward x=0: ${JSON.stringify(xs)}`)
  }
  const pillarTris = marathonTris.filter((tri) =>
    tri.every((v) => v.z >= 0.123 && v.y >= -0.315 && v.y <= -0.105 && Math.abs(v.x) <= 0.25),
  )
  assert.ok(pillarTris.length > 0, 'marathon-medal must include Brandenburg Gate columns')
  for (const tri of pillarTris) {
    const xs = tri.map((v) => v.x)
    assert.ok(Math.max(...xs) - Math.min(...xs) < 0.08, `Brandenburg Gate pillar fanned across X: ${JSON.stringify(xs)}`)
  }

  // 3. host-trophy: wing handles stay open without solid triangles fanning from |x|>0.50 to x=0
  const hostTris = captureSceneTriangles('host-trophy', 'chrome-gold')
  const outerWingTris = hostTris.filter((tri) => tri.some((v) => Math.abs(v.x) > 0.50 && v.y > -0.35))
  assert.ok(outerWingTris.length > 0, 'host-trophy must include outer wing handles')
  for (const tri of outerWingTris) {
    const xs = tri.map((v) => v.x)
    assert.ok(!xs.some((x) => Math.abs(x) < 0.10), `host-trophy wing triangle spanned to x=0: ${JSON.stringify(xs)}`)
  }
})
