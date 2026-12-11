import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  computeTournamentStatus,
  formatFreshnessBadge,
  parseEspnNbaStandings,
  parseEspnTennisRankings,
  parseEspnTennisScoreboard,
  parseOpenLigaDbMatchday,
  parseOpenLigaDbTable,
  stableStringify,
  syncSportsData,
  toBerlinDateString,
  validateRankingsDocument,
  validateTournamentsDocument,
} from '../../scripts/sync-sports-data.mjs'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const RANKINGS_PATH = new URL('../../shared/rankings.json', import.meta.url)
const TOURNAMENTS_PATH = new URL('../../shared/tournaments.json', import.meta.url)
const WORKFLOW_PATH = new URL('../../.github/workflows/daily-sports-sync.yml', import.meta.url)
const SYNC_SCRIPT_PATH = fileURLToPath(new URL('../../scripts/sync-sports-data.mjs', import.meta.url))
const SRC_RANKINGS_PATH = new URL('../../src/sportRankings.ts', import.meta.url)

const CORE_SPORTS = ['tennis', 'bjj', 'fussball', 'laufen', 'basketball']
const VALID_MODES = new Set(['live', 'curated'])
const VALID_STATUSES = new Set(['live', 'upcoming', 'completed'])

function readRankingsFixture() {
  return JSON.parse(readFileSync(RANKINGS_PATH, 'utf8'))
}

function readTournamentsFixture() {
  return JSON.parse(readFileSync(TOURNAMENTS_PATH, 'utf8'))
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function expectInvalid(fn, label) {
  let result
  try {
    result = fn()
  } catch {
    return
  }
  assert.ok(result === null || result === undefined, `${label}: expected throw or null/undefined, got ${JSON.stringify(result)}`)
}

function makeOpenLigaTablePayload(count = 10, prefix = 'Club') {
  return Array.from({ length: count }, (_, idx) => {
    const rank = idx + 1
    const matches = 20
    const won = Math.max(0, 15 - idx)
    const draw = 2
    const lost = matches - won - draw
    const goals = 45 - idx * 2
    const opponentGoals = 18 + idx * 3
    return {
      teamInfoId: 100 + rank,
      teamName: `${prefix} Team ${rank}`,
      shortName: `${prefix}${rank}`,
      matches,
      won,
      draw,
      lost,
      goals,
      opponentGoals,
      goalDiff: goals - opponentGoals,
      points: won * 3 + draw,
    }
  })
}

function makeOpenLigaMatchdayPayload({
  groupName = '14. Spieltag',
  season = 2026,
  matches,
} = {}) {
  return (
    matches ?? [
      {
        matchID: 202,
        leagueSeason: season,
        matchDateTimeUTC: '2026-12-12T17:30:00Z',
        group: { groupName, groupOrderID: 14 },
        team1: { teamName: 'Borussia Dortmund', shortName: 'BVB' },
        team2: { teamName: 'Bayern München', shortName: 'FCB' },
      },
      {
        matchID: 201,
        leagueSeason: season,
        matchDateTimeUTC: '2026-12-11T19:30:00Z',
        group: { groupName, groupOrderID: 14 },
        team1: { teamName: 'Hamburger SV', shortName: 'HSV' },
        team2: { teamName: 'FC Schalke 04', shortName: 'S04' },
      },
      {
        matchID: 301,
        leagueSeason: season,
        matchDateTimeUTC: '2026-12-19T14:30:00Z',
        group: { groupName: '15. Spieltag', groupOrderID: 15 },
        team1: { teamName: 'VfB Stuttgart', shortName: 'VfB' },
        team2: { teamName: 'RB Leipzig', shortName: 'RBL' },
      },
    ]
  )
}

function makeEspnTennisRankingsPayload({
  tour = 'atp',
  count = 12,
  update = '2026-12-11T04:00:00Z',
} = {}) {
  const ranks = Array.from({ length: count }, (_, idx) => {
    const pos = count - idx // intentionally unsorted to test sorting by `current`
    return {
      current: pos,
      points: 12000 - pos * 400,
      athlete: { displayName: `${tour.toUpperCase()} Player ${pos}` },
    }
  })
  return {
    rankings: [
      {
        ...(update !== undefined ? { update } : {}),
        ranks,
      },
    ],
  }
}

function makeEspnNbaStandingsPayload() {
  const eastTeams = [
    ['Boston Celtics', 22, 5, 0.815],
    ['Cleveland Cavaliers', 21, 5, 0.808],
    ['New York Knicks', 18, 9, 0.667],
    ['Orlando Magic', 17, 10, 0.630],
    ['Milwaukee Bucks', 15, 11, 0.577],
  ]
  const westTeams = [
    ['Oklahoma City Thunder', 22, 5, 0.815],
    ['Dallas Mavericks', 19, 8, 0.704],
    ['Memphis Grizzlies', 18, 9, 0.667],
    ['Houston Rockets', 17, 10, 0.630],
    ['Denver Nuggets', 15, 11, 0.577],
  ]
  const toEntry = ([displayName, wins, losses, winPercent]) => ({
    team: { displayName },
    stats: [
      { name: 'wins', value: wins },
      { name: 'losses', value: losses },
      ...(winPercent !== undefined ? [{ name: 'winPercent', value: winPercent }] : []),
    ],
  })
  return {
    children: [
      { name: 'Eastern Conference', abbreviation: 'East', standings: { entries: eastTeams.map(toEntry) } },
      { name: 'Western Conference', abbreviation: 'West', standings: { entries: westTeams.map(toEntry) } },
    ],
  }
}

function makeEspnTennisScoreboardPayload({
  name = 'Brisbane International',
  date = '2026-12-11T01:00:00Z',
  endDate = '2026-12-18T12:00:00Z',
  href = 'https://www.espn.com/tennis/tournament/_/id/123',
  city = 'Brisbane',
  country = 'Australia',
} = {}) {
  return {
    events: [
      {
        name,
        date,
        ...(endDate ? { endDate } : {}),
        venue: { address: { city, country } },
        season: { year: 2026, displayName: 'ATP 250' },
        links: [{ href }],
      },
    ],
  }
}

// ---------------------------------------------------------------------------
// 1. Schema & 5-sport coverage
// ---------------------------------------------------------------------------

test('shared/rankings.json passes schema validation and covers all 5 core sports + existing non-core sports', () => {
  const doc = readRankingsFixture()
  validateRankingsDocument(doc)
  assert.equal(doc.schemaVersion, 1)
  assert.equal(typeof doc.sports, 'object')

  const expectedIds = {
    tennis: [
      ['atp', 'live'],
      ['wta', 'live'],
      ['tvbb', 'curated'],
    ],
    bjj: [
      ['gi-male', 'curated'],
      ['gi-female', 'curated'],
      ['no-gi-male', 'curated'],
      ['no-gi-female', 'curated'],
    ],
    fussball: [
      ['bl1', 'live'],
      ['bl2', 'live'],
    ],
    laufen: [
      ['world-marathon', 'curated'],
      ['dlv-road', 'curated'],
    ],
    basketball: [
      ['bbl', 'curated'],
      ['nba', 'live'],
    ],
  }

  for (const sport of CORE_SPORTS) {
    const list = doc.sports[sport]
    assert.ok(Array.isArray(list) && list.length >= 2, `expected >= 2 rankings for ${sport}`)
    const byId = new Map(list.map((item) => [item.id, item]))
    for (const [id, mode] of expectedIds[sport]) {
      const entry = byId.get(id)
      assert.ok(entry, `missing ranking ${sport}.${id}`)
      assert.equal(entry.fetchMode, mode, `${sport}.${id} fetchMode mismatch`)
    }
  }

  const nba = doc.sports.basketball.find((entry) => entry.id === 'nba')
  assert.equal(nba?.metricLabel, 'Siege')

  assert.ok(Array.isArray(doc.sports.schwimmen) && doc.sports.schwimmen.length >= 1, 'schwimmen rankings preserved')
  assert.ok(Array.isArray(doc.sports.klettern) && doc.sports.klettern.length >= 1, 'klettern rankings preserved')

  for (const [sport, list] of Object.entries(doc.sports)) {
    const ids = new Set()
    for (const entry of list) {
      assert.equal(typeof entry.id, 'string')
      assert.ok(entry.id.trim().length > 0, `empty id in ${sport}`)
      assert.equal(ids.has(entry.id), false, `duplicate ranking id ${sport}.${entry.id}`)
      ids.add(entry.id)

      for (const field of ['label', 'category', 'organisation', 'source']) {
        assert.equal(typeof entry[field], 'string', `${sport}.${entry.id}.${field} must be string`)
        assert.ok(entry[field].trim().length > 0, `${sport}.${entry.id}.${field} must be non-empty`)
      }

      assert.ok(VALID_MODES.has(entry.fetchMode), `invalid fetchMode on ${sport}.${entry.id}`)
      const url = new URL(entry.href)
      assert.equal(url.protocol, 'https:', `href must be https on ${sport}.${entry.id}: ${entry.href}`)

      assert.equal(typeof entry.updatedAt, 'string', `missing updatedAt on ${sport}.${entry.id}`)
      assert.ok(!Number.isNaN(Date.parse(entry.updatedAt)), `invalid updatedAt on ${sport}.${entry.id}: ${entry.updatedAt}`)
      if (entry.sourceUpdatedAt !== undefined) {
        assert.ok(!Number.isNaN(Date.parse(entry.sourceUpdatedAt)), `invalid sourceUpdatedAt on ${sport}.${entry.id}`)
      }

      if (CORE_SPORTS.includes(sport)) {
        assert.ok(Array.isArray(entry.rows) && entry.rows.length >= 5, `${sport}.${entry.id} must have >= 5 rows`)
      }
      if (entry.rows !== undefined) {
        assert.ok(Array.isArray(entry.rows), `${sport}.${entry.id}.rows must be array`)
        for (const row of entry.rows) {
          assert.equal(typeof row.name, 'string')
          assert.ok(row.name.trim().length > 0, `empty row name in ${sport}.${entry.id}`)
          if (row.points !== undefined) {
            assert.ok(Number.isFinite(row.points), `non-finite points in ${sport}.${entry.id}`)
          }
          if (row.club !== undefined) {
            assert.equal(typeof row.club, 'string')
            assert.ok(row.club.trim().length > 0, `empty club in ${sport}.${entry.id}`)
          }
        }
      }
    }
  }
})

test('shared/tournaments.json passes schema validation and covers all 5 core sports with valid dates & timestamps', () => {
  const doc = readTournamentsFixture()
  validateTournamentsDocument(doc)
  assert.equal(doc.schemaVersion, 1)
  assert.ok(Array.isArray(doc.tournaments))

  const ids = new Set()
  const countBySport = new Map(CORE_SPORTS.map((s) => [s, 0]))
  const feedIds = new Set()

  for (const item of doc.tournaments) {
    assert.equal(typeof item.id, 'string')
    assert.ok(item.id.trim().length > 0)
    assert.equal(ids.has(item.id), false, `duplicate tournament id: ${item.id}`)
    ids.add(item.id)

    assert.ok(CORE_SPORTS.includes(item.sport), `unexpected tournament sport: ${item.sport}`)
    countBySport.set(item.sport, (countBySport.get(item.sport) ?? 0) + 1)

    for (const field of ['title', 'subtitle', 'location', 'source']) {
      assert.equal(typeof item[field], 'string', `${item.id}.${field} must be string`)
      assert.ok(item[field].trim().length > 0, `${item.id}.${field} must be non-empty`)
    }

    assert.match(item.startDate, /^\d{4}-\d{2}-\d{2}$/, `invalid startDate on ${item.id}`)
    assert.match(item.endDate, /^\d{4}-\d{2}-\d{2}$/, `invalid endDate on ${item.id}`)
    assert.ok(item.endDate >= item.startDate, `endDate < startDate on ${item.id}: ${item.startDate}..${item.endDate}`)
    assert.ok(VALID_STATUSES.has(item.status), `invalid status on ${item.id}: ${item.status}`)
    assert.ok(VALID_MODES.has(item.fetchMode), `invalid fetchMode on ${item.id}`)

    const url = new URL(item.href)
    assert.equal(url.protocol, 'https:', `href must be https on ${item.id}: ${item.href}`)
    assert.ok(!Number.isNaN(Date.parse(item.updatedAt)), `invalid updatedAt on ${item.id}: ${item.updatedAt}`)
    if (item.sourceUpdatedAt !== undefined) {
      assert.ok(!Number.isNaN(Date.parse(item.sourceUpdatedAt)), `invalid sourceUpdatedAt on ${item.id}`)
    }
    if (item.feedId) feedIds.add(item.feedId)
  }

  for (const sport of CORE_SPORTS) {
    assert.ok((countBySport.get(sport) ?? 0) >= 2, `expected >= 2 tournaments for ${sport}`)
  }

  for (const requiredFeed of ['openligadb-bl1', 'openligadb-bl2', 'openligadb-dfb', 'openligadb-ucl']) {
    assert.ok(feedIds.has(requiredFeed), `missing live football feedId: ${requiredFeed}`)
  }
})

// ---------------------------------------------------------------------------
// 2. Europe/Berlin timezone, DST edge cases & tournament status
// ---------------------------------------------------------------------------

test('toBerlinDateString converts UTC timestamps in CET/CEST and handles invalid dates safely', () => {
  // CEST (UTC+2) midnight boundary
  assert.equal(toBerlinDateString('2026-06-15T22:30:00.000Z'), '2026-06-16')
  assert.equal(toBerlinDateString('2026-06-15T21:59:59.000Z'), '2026-06-15')
  // CET (UTC+1) midnight boundary
  assert.equal(toBerlinDateString('2026-12-10T23:30:00.000Z'), '2026-12-11')
  assert.equal(toBerlinDateString('2026-12-10T22:59:59.000Z'), '2026-12-10')
  // Invalid inputs never throw RangeError
  assert.equal(toBerlinDateString('not-a-date'), null)
  assert.equal(toBerlinDateString(''), null)
  assert.equal(toBerlinDateString(new Date('invalid')), null)
})

test('formatFreshnessBadge handles Berlin DST fall-back (25h day), spring-forward (23h day), midnight, and invalid inputs', () => {
  // Normal CEST day across UTC midnight
  const cestMidnightNow = new Date('2026-06-15T22:30:00.000Z') // 2026-06-16 00:30 CEST
  assert.equal(formatFreshnessBadge('2026-06-16T08:00:00.000Z', cestMidnightNow), 'Stand: Heute')
  assert.equal(formatFreshnessBadge('2026-06-15T12:00:00.000Z', cestMidnightNow), 'Stand: Gestern')
  assert.equal(formatFreshnessBadge('2026-06-14T12:00:00.000Z', cestMidnightNow), 'Stand: 14.06.2026')

  // 25-hour DST fall-back day in Europe/Berlin: 2026-10-25
  // At 2026-10-25T22:30:00Z (= 2026-10-25 23:30 CET), subtracting 86_400_000ms gives
  // 2026-10-24T22:30:00Z (= 2026-10-25 00:30 CEST), which would wrongly call 2026-10-25 "Gestern"!
  const dstFallBackNow = new Date('2026-10-25T22:30:00.000Z')
  assert.equal(formatFreshnessBadge('2026-10-25T00:30:00.000Z', dstFallBackNow), 'Stand: Heute')
  assert.equal(formatFreshnessBadge('2026-10-24T10:00:00.000Z', dstFallBackNow), 'Stand: Gestern')
  assert.equal(formatFreshnessBadge('2026-10-23T12:00:00.000Z', dstFallBackNow), 'Stand: 23.10.2026')

  // 23-hour DST spring-forward day in Europe/Berlin: 2026-03-29
  const dstSpringForwardNow = new Date('2026-03-29T01:30:00.000Z') // 2026-03-29 03:30 CEST
  assert.equal(formatFreshnessBadge('2026-03-29T00:30:00.000Z', dstSpringForwardNow), 'Stand: Heute')
  assert.equal(formatFreshnessBadge('2026-03-28T12:00:00.000Z', dstSpringForwardNow), 'Stand: Gestern')

  // Invalid / unparseable timestamps must never throw
  assert.equal(formatFreshnessBadge('invalid-timestamp', cestMidnightNow), 'Stand: Unbekannt')
  assert.equal(formatFreshnessBadge('', cestMidnightNow), 'Stand: Unbekannt')
  assert.equal(formatFreshnessBadge(undefined, cestMidnightNow), 'Stand: Unbekannt')
})

test('computeTournamentStatus evaluates live, upcoming, and completed in Europe/Berlin timezone', () => {
  // 2026-07-01T22:30:00.000Z == 2026-07-02 00:30 CEST in Berlin
  const nowBerlinJuly2 = new Date('2026-07-01T22:30:00.000Z')
  assert.equal(computeTournamentStatus('2026-07-02', '2026-07-05', nowBerlinJuly2), 'live')
  assert.equal(computeTournamentStatus('2026-07-01', '2026-07-02', nowBerlinJuly2), 'live')
  assert.equal(computeTournamentStatus('2026-07-03', '2026-07-06', nowBerlinJuly2), 'upcoming')
  assert.equal(computeTournamentStatus('2026-06-29', '2026-07-01', nowBerlinJuly2), 'completed')
})

// ---------------------------------------------------------------------------
// 3. Upstream parser unit tests, validators & stableStringify
// ---------------------------------------------------------------------------

test('parseOpenLigaDbTable parses top 8 teams, formats goalDiff sign, and rejects empty/malformed payloads', () => {
  const payload = makeOpenLigaTablePayload(10, 'BL')
  payload[8].goalDiff = 0
  // Make team 7 have negative goalDiff
  payload[6].goals = 15
  payload[6].opponentGoals = 18
  payload[6].goalDiff = -3

  const res = parseOpenLigaDbTable(payload)
  const rows = Array.isArray(res) ? res : res.rows
  assert.equal(rows.length, 8)
  assert.equal(rows[0].name, 'BL Team 1')
  assert.equal(rows[0].points, 47)
  assert.equal(rows[0].club, '20 Sp. · 15S 2U 3N · +27')
  assert.equal(rows[6].club, '20 Sp. · 9S 2U 9N · -3')

  expectInvalid(() => parseOpenLigaDbTable([]), 'empty OpenLigaDB table')
  expectInvalid(() => parseOpenLigaDbTable([{ teamName: '', points: 10 }]), 'blank teamName')
  expectInvalid(() => parseOpenLigaDbTable([{ teamName: 'FCB', points: Number.NaN }]), 'NaN points')
})

test('parseOpenLigaDbMatchday selects earliest group, handles UTC & local Berlin dates, and builds subtitle', () => {
  const now = new Date('2026-12-11T10:00:00.000Z')
  const parsed = parseOpenLigaDbMatchday(makeOpenLigaMatchdayPayload(), { now })
  assert.equal(parsed.startDate, '2026-12-11')
  assert.equal(parsed.endDate, '2026-12-12')
  assert.equal(parsed.status, 'live')
  assert.ok(parsed.subtitle.includes('14. Spieltag'), `subtitle missing groupName: ${parsed.subtitle}`)
  assert.ok(parsed.subtitle.includes('HSV') && parsed.subtitle.includes('S04'), `subtitle missing earliest fixture: ${parsed.subtitle}`)

  // Local matchDateTime without Z/offset should keep Berlin calendar date directly
  const localOnly = parseOpenLigaDbMatchday(
    [
      {
        matchID: 1,
        matchDateTime: '2026-12-20T00:15:00',
        group: { groupName: '16. Spieltag' },
        team1: { teamName: 'Eintracht Frankfurt', shortName: '' },
        team2: { teamName: 'SC Freiburg', shortName: 'SCF' },
      },
    ],
    { now },
  )
  assert.equal(localOnly.startDate, '2026-12-20')
  assert.equal(localOnly.endDate, '2026-12-20')
  assert.equal(localOnly.status, 'upcoming')
  assert.ok(localOnly.subtitle.includes('Eintracht Frankfurt') && localOnly.subtitle.includes('SCF'))

  expectInvalid(() => parseOpenLigaDbMatchday([], { now }), 'empty matchday')
  expectInvalid(
    () => parseOpenLigaDbMatchday([{ matchDateTimeUTC: 'invalid', group: { groupName: '1. Spieltag' } }], { now }),
    'invalid match date',
  )
})

test('parseEspnTennisRankings sorts top 10, extracts valid update timestamp, and ignores invalid update strings', () => {
  const res = parseEspnTennisRankings(makeEspnTennisRankingsPayload({ tour: 'atp', count: 12, update: '2026-12-11T04:00:00Z' }))
  const rows = Array.isArray(res) ? res : res.rows
  const ts = res?.upstreamTimestamp ?? res?.sourceUpdatedAt
  assert.equal(rows.length, 10)
  assert.equal(rows[0].name, 'ATP Player 1')
  assert.equal(rows[9].name, 'ATP Player 10')
  assert.equal(ts, '2026-12-11T04:00:00.000Z')

  // Unparseable update string must not throw
  const badUpdateRes = parseEspnTennisRankings(makeEspnTennisRankingsPayload({ tour: 'wta', count: 6, update: 'not-a-timestamp' }))
  const badRows = Array.isArray(badUpdateRes) ? badUpdateRes : badUpdateRes.rows
  const badTs = badUpdateRes?.upstreamTimestamp ?? badUpdateRes?.sourceUpdatedAt
  assert.equal(badRows.length, 6)
  assert.ok(badTs === undefined || badTs === null, `expected null/undefined timestamp for invalid update, got ${badTs}`)

  expectInvalid(() => parseEspnTennisRankings(makeEspnTennisRankingsPayload({ count: 4 })), 'fewer than 5 rankings')
})

test('parseEspnNbaStandings normalizes conferences, sorts deterministically with tie-breakers, and slices top 8', () => {
  const payload = makeEspnNbaStandingsPayload()
  // Remove explicit winPercent on first West team to test fallback calculation: 22/(22+5)=0.8148 vs 0.815
  payload.children[1].standings.entries[0].stats = [
    { name: 'wins', value: 22 },
    { name: 'losses', value: 5 },
  ]
  const res = parseEspnNbaStandings(payload)
  const rows = Array.isArray(res) ? res : res.rows
  assert.equal(rows.length, 8)
  assert.equal(rows[0].name, 'Boston Celtics')
  assert.equal(rows[0].points, 22)
  assert.equal(rows[0].club, 'East · 22–5')
  assert.equal(rows[1].name, 'Oklahoma City Thunder')
  assert.equal(rows[1].club, 'West · 22–5')

  expectInvalid(
    () =>
      parseEspnNbaStandings({
        children: [{ name: 'Eastern Conference', standings: { entries: payload.children[0].standings.entries.slice(0, 3) } }],
      }),
    'fewer than 8 NBA teams',
  )
})

test('parseEspnTennisScoreboard validates event dates, defaults endDate, validates https href, and rejects empty/invalid', () => {
  const now = new Date('2026-12-12T10:00:00.000Z')
  const parsed = parseEspnTennisScoreboard(makeEspnTennisScoreboardPayload(), { now })
  assert.equal(parsed.title, 'Brisbane International')
  assert.equal(parsed.startDate, '2026-12-11')
  assert.equal(parsed.endDate, '2026-12-18')
  assert.equal(parsed.status, 'live')
  assert.equal(parsed.href, 'https://www.espn.com/tennis/tournament/_/id/123')
  assert.ok(parsed.location.includes('Brisbane'))

  // Missing endDate defaults to startDate; non-https link falls back to canonical ATP URL
  const fallback = parseEspnTennisScoreboard(
    makeEspnTennisScoreboardPayload({
      date: '2026-12-20T10:00:00Z',
      endDate: '',
      href: 'http://insecure.example.com/atp',
    }),
    { now },
  )
  assert.equal(fallback.startDate, '2026-12-20')
  assert.equal(fallback.endDate, '2026-12-20')
  assert.equal(fallback.status, 'upcoming')
  assert.equal(fallback.href, 'https://www.atptour.com/en/scores/current')

  expectInvalid(() => parseEspnTennisScoreboard({ events: [] }, { now }), 'empty scoreboard events')
  expectInvalid(
    () =>
      parseEspnTennisScoreboard(
        makeEspnTennisScoreboardPayload({ date: '2026-12-20T10:00:00Z', endDate: '2026-12-18T10:00:00Z' }),
        { now },
      ),
    'endDate < startDate',
  )
})

test('validateRankingsDocument and validateTournamentsDocument reject corrupted data and stableStringify is deterministic', () => {
  const badRankings = readRankingsFixture()
  badRankings.sports.tennis[0].href = 'http://insecure.example.com'
  assert.throws(() => validateRankingsDocument(badRankings))

  const missingSport = readRankingsFixture()
  delete missingSport.sports.basketball
  assert.throws(() => validateRankingsDocument(missingSport))

  const badTournaments = readTournamentsFixture()
  badTournaments.tournaments[0].endDate = '1999-01-01'
  assert.throws(() => validateTournamentsDocument(badTournaments))

  const badStatus = readTournamentsFixture()
  badStatus.tournaments[0].status = 'unknown'
  assert.throws(() => validateTournamentsDocument(badStatus))

  const a = stableStringify({ z: 1, a: { d: 4, b: 2 } })
  const b = stableStringify({ a: { b: 2, d: 4 }, z: 1 })
  assert.equal(a, b)
  assert.ok(a.endsWith('\n'))
  assert.ok(a.includes('\n  "a": {\n'))
})

// ---------------------------------------------------------------------------
// 4. syncSportsData integration: live mocks, fallbacks, timestamps, offline, idempotency
// ---------------------------------------------------------------------------

function buildFullLiveMockFetch({
  tableBl1 = makeOpenLigaTablePayload(10, 'LiveBL1'),
  tableBl2 = makeOpenLigaTablePayload(10, 'LiveBL2'),
  matchBl1 = makeOpenLigaMatchdayPayload({ groupName: '14. Spieltag', season: 2026 }),
  matchBl2 = makeOpenLigaMatchdayPayload({ groupName: '16. Spieltag', season: 2026 }),
  matchDfb = makeOpenLigaMatchdayPayload({ groupName: 'Achtelfinale', season: 2026 }),
  matchUcl = makeOpenLigaMatchdayPayload({ groupName: '6. Spieltag', season: 2026 }),
  atp = makeEspnTennisRankingsPayload({ tour: 'atp', update: '2026-12-11T04:00:00Z' }),
  wta = makeEspnTennisRankingsPayload({ tour: 'wta', update: '2026-12-11T04:30:00Z' }),
  nba = makeEspnNbaStandingsPayload(),
  scoreboard = makeEspnTennisScoreboardPayload(),
  overrides = {},
} = {}) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, init })
    assert.ok(init.signal instanceof AbortSignal, `missing AbortSignal for ${url}`)
    const headers = new Headers(init.headers)
    assert.equal(headers.get('accept'), 'application/json')
    assert.equal(headers.get('user-agent'), 'SportyDailySync/1.0')

    for (const [pattern, handler] of Object.entries(overrides)) {
      if (url.includes(pattern)) {
        return typeof handler === 'function' ? handler(url, init) : handler
      }
    }

    if (url.endsWith('/getmatchdata/bl1')) return jsonResponse(matchBl1)
    if (url.endsWith('/getmatchdata/bl2')) return jsonResponse(matchBl2)
    if (url.endsWith('/getmatchdata/dfb')) return jsonResponse(matchDfb)
    if (url.endsWith('/getmatchdata/ucl')) return jsonResponse(matchUcl)
    if (url.includes('/getbltable/bl1/')) return jsonResponse(tableBl1)
    if (url.includes('/getbltable/bl2/')) return jsonResponse(tableBl2)
    if (url.includes('/tennis/atp/rankings')) return jsonResponse(atp)
    if (url.includes('/tennis/wta/rankings')) return jsonResponse(wta)
    if (url.includes('/basketball/nba/standings')) return jsonResponse(nba)
    if (url.includes('/tennis/atp/scoreboard')) return jsonResponse(scoreboard)

    return new Response('Not found', { status: 404 })
  }
  return { fetchImpl, calls }
}

function ensureAtpScoreboardEntry(tournamentsDoc) {
  const hasEntry = tournamentsDoc.tournaments.some((t) => t.feedId === 'espn-atp-scoreboard' || t.id === 'atp-tour-current')
  if (hasEntry) return tournamentsDoc
  return {
    ...tournamentsDoc,
    tournaments: [
      ...tournamentsDoc.tournaments,
      {
        id: 'atp-tour-current',
        sport: 'tennis',
        title: 'Previous ATP Event',
        subtitle: 'ATP Tour · Vorheriges Turnier',
        location: 'Old City',
        startDate: '2026-11-01',
        endDate: '2026-11-08',
        status: 'completed',
        source: 'ATP Tour / ESPN',
        href: 'https://www.atptour.com/en/scores/current',
        fetchMode: 'live',
        updatedAt: '2026-11-08T10:00:00.000Z',
        feedId: 'espn-atp-scoreboard',
      },
    ],
  }
}

test('syncSportsData updates live sources accurately, keeps curated sources untouched, and is idempotent across 2 runs', async () => {
  const rankingsBefore = readRankingsFixture()
  const tournamentsBefore = ensureAtpScoreboardEntry(readTournamentsFixture())
  const now1 = new Date('2026-12-11T05:15:00.000Z')
  const { fetchImpl } = buildFullLiveMockFetch()

  const run1 = await syncSportsData({
    rankings: structuredClone(rankingsBefore),
    tournaments: structuredClone(tournamentsBefore),
    now: now1,
    fetchImpl,
  })

  validateRankingsDocument(run1.rankings)
  validateTournamentsDocument(run1.tournaments)

  // Live rankings updated
  const atp1 = run1.rankings.sports.tennis.find((r) => r.id === 'atp')
  assert.equal(atp1.rows.length, 10)
  assert.equal(atp1.rows[0].name, 'ATP Player 1')
  assert.equal(atp1.updatedAt, '2026-12-11T04:00:00.000Z')
  assert.equal(atp1.sourceUpdatedAt, '2026-12-11T04:00:00.000Z')

  const bl1_1 = run1.rankings.sports.fussball.find((r) => r.id === 'bl1')
  assert.equal(bl1_1.rows.length, 8)
  assert.equal(bl1_1.rows[0].name, 'LiveBL1 Team 1')
  assert.equal(bl1_1.updatedAt, now1.toISOString())

  const nba1 = run1.rankings.sports.basketball.find((r) => r.id === 'nba')
  assert.equal(nba1.rows.length, 8)
  assert.equal(nba1.rows[0].name, 'Boston Celtics')
  assert.equal(nba1.updatedAt, now1.toISOString())

  // Live tournaments updated
  const bl1Match1 = run1.tournaments.tournaments.find((t) => t.feedId === 'openligadb-bl1')
  assert.ok(bl1Match1.subtitle.includes('14. Spieltag'))
  assert.equal(bl1Match1.startDate, '2026-12-11')
  assert.equal(bl1Match1.status, 'live')
  assert.equal(bl1Match1.updatedAt, now1.toISOString())

  const atpEvent1 = run1.tournaments.tournaments.find((t) => t.feedId === 'espn-atp-scoreboard')
  assert.equal(atpEvent1.title, 'Brisbane International')
  assert.equal(atpEvent1.updatedAt, now1.toISOString())

  // Curated rankings and tournaments MUST preserve their curated rows & updatedAt completely unchanged
  for (const [sport, list] of Object.entries(rankingsBefore.sports)) {
    for (const orig of list.filter((r) => r.fetchMode === 'curated')) {
      const next = run1.rankings.sports[sport].find((r) => r.id === orig.id)
      assert.deepEqual(next, orig, `curated ranking ${sport}.${orig.id} must remain unchanged`)
    }
  }
  for (const orig of tournamentsBefore.tournaments.filter((t) => t.fetchMode === 'curated')) {
    const next = run1.tournaments.tournaments.find((t) => t.id === orig.id)
    assert.equal(next.updatedAt, orig.updatedAt, `curated tournament ${orig.id}.updatedAt must remain unchanged`)
    assert.equal(next.sourceUpdatedAt, orig.sourceUpdatedAt)
    assert.equal(next.title, orig.title)
    assert.equal(next.subtitle, orig.subtitle)
  }

  // Run 2 at a later timestamp with identical upstream data -> byte-for-byte identical output!
  const now2 = new Date('2026-12-11T06:15:00.000Z')
  const { fetchImpl: fetchImpl2 } = buildFullLiveMockFetch()
  const run2 = await syncSportsData({
    rankings: structuredClone(run1.rankings),
    tournaments: structuredClone(run1.tournaments),
    now: now2,
    fetchImpl: fetchImpl2,
  })

  assert.equal(run1.changed, true, 'run1 should report changed=true')
  assert.equal(run2.changed, false, 'run2 should report changed=false')
  assert.equal(stableStringify(run2.rankings), stableStringify(run1.rankings), 'rankings sync must be 2-run idempotent')
  assert.equal(stableStringify(run2.tournaments), stableStringify(run1.tournaments), 'tournaments sync must be 2-run idempotent')
})

test('syncSportsData retries season - 1 ONLY on empty OpenLigaDB 200 [] table, and derives Berlin season when matchdata fails', async () => {
  const rankingsBefore = readRankingsFixture()
  const tournamentsBefore = readTournamentsFixture()
  const now = new Date('2026-09-15T10:00:00.000Z') // Berlin 2026-09-15 -> season 2026

  // Case A: getmatchdata/bl1 fails with 500, getbltable/bl1/2026 returns [], getbltable/bl1/2025 returns valid table
  const { fetchImpl, calls } = buildFullLiveMockFetch({
    overrides: {
      '/getmatchdata/bl1': () => new Response('Server Error', { status: 500 }),
      '/getbltable/bl1/2026': () => jsonResponse([]),
      '/getbltable/bl1/2025': () => jsonResponse(makeOpenLigaTablePayload(8, 'Fallback2025')),
      '/getbltable/bl2/2026': () => new Response('Server Error', { status: 500 }),
    },
  })

  const result = await syncSportsData({
    rankings: structuredClone(rankingsBefore),
    tournaments: structuredClone(tournamentsBefore),
    now,
    fetchImpl,
  })

  const requestedUrls = calls.map((c) => c.url)
  assert.ok(requestedUrls.some((u) => u.endsWith('/getbltable/bl1/2026')), 'must attempt current Berlin season 2026 even when matchdata fails')
  assert.ok(requestedUrls.some((u) => u.endsWith('/getbltable/bl1/2025')), 'must fallback to season - 1 on empty 200 []')
  assert.equal(
    requestedUrls.some((u) => u.endsWith('/getbltable/bl2/2025')),
    false,
    'must NOT retry season - 1 on HTTP 500 error',
  )

  const bl1 = result.rankings.sports.fussball.find((r) => r.id === 'bl1')
  assert.equal(bl1.rows[0].name, 'Fallback2025 Team 1')
  assert.equal(bl1.updatedAt, now.toISOString())

  // bl2 failed with HTTP 500 -> previous rows & updatedAt preserved unchanged
  const origBl2 = rankingsBefore.sports.fussball.find((r) => r.id === 'bl2')
  const nextBl2 = result.rankings.sports.fussball.find((r) => r.id === 'bl2')
  assert.deepEqual(nextBl2, origBl2)
})

test('syncSportsData isolates per-source failures (HTTP 500, network error, timeout, malformed JSON, empty events) and preserves failed rows & updatedAt', async () => {
  const rankingsBefore = readRankingsFixture()
  const tournamentsBefore = ensureAtpScoreboardEntry(readTournamentsFixture())
  const now = new Date('2026-12-11T05:15:00.000Z')

  const { fetchImpl } = buildFullLiveMockFetch({
    overrides: {
      '/tennis/wta/rankings': () => new Response('Upstream 500', { status: 500 }),
      '/getbltable/bl2/': () => Promise.reject(new TypeError('network down')),
      '/getmatchdata/ucl': () => Promise.reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError')),
      '/basketball/nba/standings': () => new Response('{bad json', { status: 200 }),
      '/tennis/atp/scoreboard': () => jsonResponse({ events: [] }),
    },
  })

  const result = await syncSportsData({
    rankings: structuredClone(rankingsBefore),
    tournaments: structuredClone(tournamentsBefore),
    now,
    fetchImpl,
  })

  validateRankingsDocument(result.rankings)
  validateTournamentsDocument(result.tournaments)

  // Healthy sources updated
  const atp = result.rankings.sports.tennis.find((r) => r.id === 'atp')
  assert.equal(atp.rows[0].name, 'ATP Player 1')
  assert.equal(atp.updatedAt, '2026-12-11T04:00:00.000Z')

  const bl1 = result.rankings.sports.fussball.find((r) => r.id === 'bl1')
  assert.equal(bl1.rows[0].name, 'LiveBL1 Team 1')
  assert.equal(bl1.updatedAt, now.toISOString())

  const bl1Match = result.tournaments.tournaments.find((t) => t.feedId === 'openligadb-bl1')
  assert.equal(bl1Match.updatedAt, now.toISOString())

  // Failed / empty sources MUST preserve previous valid rows/fields AND previous updatedAt/sourceUpdatedAt unchanged
  const origWta = rankingsBefore.sports.tennis.find((r) => r.id === 'wta')
  assert.deepEqual(result.rankings.sports.tennis.find((r) => r.id === 'wta'), origWta)

  const origBl2 = rankingsBefore.sports.fussball.find((r) => r.id === 'bl2')
  assert.deepEqual(result.rankings.sports.fussball.find((r) => r.id === 'bl2'), origBl2)

  const origNba = rankingsBefore.sports.basketball.find((r) => r.id === 'nba')
  assert.deepEqual(result.rankings.sports.basketball.find((r) => r.id === 'nba'), origNba)

  const origUcl = tournamentsBefore.tournaments.find((t) => t.feedId === 'openligadb-ucl')
  const nextUcl = result.tournaments.tournaments.find((t) => t.feedId === 'openligadb-ucl')
  assert.equal(nextUcl.subtitle, origUcl.subtitle)
  assert.equal(nextUcl.updatedAt, origUcl.updatedAt)
  assert.equal(nextUcl.sourceUpdatedAt, origUcl.sourceUpdatedAt)

  const origAtpEvent = tournamentsBefore.tournaments.find((t) => t.feedId === 'espn-atp-scoreboard')
  const nextAtpEvent = result.tournaments.tournaments.find((t) => t.feedId === 'espn-atp-scoreboard')
  assert.equal(nextAtpEvent.title, origAtpEvent.title)
  assert.equal(nextAtpEvent.updatedAt, origAtpEvent.updatedAt)
  assert.equal(nextAtpEvent.sourceUpdatedAt, origAtpEvent.sourceUpdatedAt)
})

test('syncSportsData --offline makes zero fetch calls, preserves all rows and updatedAt, and recomputes tournament status', async () => {
  const rankingsBefore = readRankingsFixture()
  const tournamentsBefore = readTournamentsFixture()
  // Pick a date inside one curated tournament or far in the future to confirm status recomputation
  const targetTournament = tournamentsBefore.tournaments.find((t) => t.fetchMode === 'curated')
  assert.ok(targetTournament)
  const midDate = new Date(`${targetTournament.startDate}T12:00:00.000Z`)

  const result = await syncSportsData({
    rankings: structuredClone(rankingsBefore),
    tournaments: structuredClone(tournamentsBefore),
    now: midDate,
    offline: true,
    fetchImpl: () => {
      assert.fail('fetchImpl must NOT be called when offline: true')
    },
  })

  assert.equal(stableStringify(result.rankings), stableStringify(rankingsBefore))

  for (const orig of tournamentsBefore.tournaments) {
    const next = result.tournaments.tournaments.find((t) => t.id === orig.id)
    assert.equal(next.updatedAt, orig.updatedAt, `offline mode changed updatedAt on ${orig.id}`)
    assert.equal(next.sourceUpdatedAt, orig.sourceUpdatedAt)
    assert.equal(next.title, orig.title)
    assert.equal(next.subtitle, orig.subtitle)
    assert.equal(next.status, computeTournamentStatus(orig.startDate, orig.endDate, midDate))
  }
})

// ---------------------------------------------------------------------------
// 5. CLI & GitHub Actions workflow & src/sportRankings.ts consistency
// ---------------------------------------------------------------------------

test('scripts/sync-sports-data.mjs --offline --dry-run exits 0 without modifying shared files and package.json wires sync:sports', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.scripts?.['sync:sports'], 'node scripts/sync-sports-data.mjs')

  const rankingsBefore = readFileSync(RANKINGS_PATH, 'utf8')
  const tournamentsBefore = readFileSync(TOURNAMENTS_PATH, 'utf8')

  const proc = spawnSync(process.execPath, [SYNC_SCRIPT_PATH, '--offline', '--dry-run'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  })

  assert.equal(proc.status, 0, `expected exit 0, got ${proc.status}: ${proc.stderr}`)
  assert.equal(readFileSync(RANKINGS_PATH, 'utf8'), rankingsBefore)
  assert.equal(readFileSync(TOURNAMENTS_PATH, 'utf8'), tournamentsBefore)
})

test('.github/workflows/daily-sports-sync.yml has valid YAML formatting and required automation triggers/permissions/steps', () => {
  const raw = readFileSync(WORKFLOW_PATH, 'utf8')
  assert.equal(raw.includes('\t'), false, 'YAML must not contain tab characters')

  const lines = raw.split(/\r?\n/)
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (!line.trim() || line.trim().startsWith('#')) continue
    const leadingSpaces = line.match(/^ */)?.[0].length ?? 0
    assert.equal(leadingSpaces % 2, 0, `odd indentation on line ${i + 1}: ${line}`)
  }

  assert.match(raw, /^name:\s*Daily Sports Sync\b/m)
  assert.match(raw, /cron:\s*['"]15 5 \* \* \*['"]/)
  assert.match(raw, /\bworkflow_dispatch\s*:/)
  assert.match(raw, /\bcontents:\s*write\b/)
  assert.match(raw, /\bpull-requests:\s*write\b/)
  assert.match(raw, /\bgroup:\s*daily-sports-sync\b/)
  assert.match(raw, /\bcancel-in-progress:\s*false\b/)
  assert.match(raw, /node scripts\/sync-sports-data\.mjs\b/)
  assert.match(raw, /\bnpm run check\b/)
  assert.match(raw, /\bnpm run test:pilot\b/)
  assert.match(raw, /\bnpm run build\b/)
  assert.match(raw, /automation\/daily-sports-sync/)
  assert.match(raw, /git fetch origin automation\/daily-sports-sync/)
  assert.match(raw, /--force-with-lease/)
  assert.match(raw, /\bgh pr list\b/)
  assert.match(raw, /\bgh pr edit\b/)
  assert.match(raw, /\bgh pr create\b/)
})

test('src/sportRankings.ts matches SPEC.md shared JSON and DST-safe Berlin helper contract when integrated', (t) => {
  const srcText = readFileSync(SRC_RANKINGS_PATH, 'utf8')
  if (!srcText.includes('shared/rankings.json')) {
    t.skip('M2 src/sportRankings.ts integration not yet present')
    return
  }
  assert.match(srcText, /shared\/rankings\.json/)
  assert.match(srcText, /shared\/tournaments\.json/)
  for (const symbol of [
    'toBerlinDateString',
    'formatFreshnessBadge',
    'computeTournamentStatus',
    'tournamentStatusLabel',
    'formatTournamentDateRange',
    'sortTournaments',
    'rankingsBySport',
    'tournaments',
    'tournamentsBySport',
  ]) {
    assert.match(srcText, new RegExp(`export\\s+(?:function|const|async function)\\s+${symbol}\\b`), `missing export ${symbol} in src/sportRankings.ts`)
  }
  assert.match(srcText, /Europe\/Berlin/)
  assert.match(srcText, /Date\.UTC/)
  assert.equal(/86_?400_?000/.test(srcText), false, 'src/sportRankings.ts must not subtract 86_400_000 for yesterdayBerlin')
})
