#!/usr/bin/env node

import { realpathSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const CORE_SPORTS = ['tennis', 'bjj', 'fussball', 'laufen', 'basketball']
const TOURNAMENT_STATUSES = new Set(['live', 'upcoming', 'completed'])
const FETCH_MODES = new Set(['live', 'curated'])
const DEFAULT_TIMEOUT_MS = 10_000

const REQUEST_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'SportyDailySync/1.0',
}

const MATCHDAY_FEED_CONFIG = {
  'openligadb-bl1': {
    url: 'https://api.openligadb.de/getmatchdata/bl1',
    baseTitle: '1. Bundesliga',
    leagueKey: 'bl1',
  },
  'openligadb-bl2': {
    url: 'https://api.openligadb.de/getmatchdata/bl2',
    baseTitle: '2. Bundesliga',
    leagueKey: 'bl2',
  },
  'openligadb-dfb': {
    url: 'https://api.openligadb.de/getmatchdata/dfb',
    baseTitle: 'DFB-Pokal',
    leagueKey: 'dfb',
  },
  'openligadb-ucl': {
    url: 'https://api.openligadb.de/getmatchdata/ucl',
    baseTitle: 'UEFA Champions League',
    leagueKey: 'ucl',
  },
}

const RANKING_LIVE_CONFIG = {
  'tennis:atp': {
    type: 'espn-tennis',
    url: 'https://site.api.espn.com/apis/site/v2/sports/tennis/atp/rankings',
  },
  'tennis:wta': {
    type: 'espn-tennis',
    url: 'https://site.api.espn.com/apis/site/v2/sports/tennis/wta/rankings',
  },
  'fussball:bl1': {
    type: 'openligadb-table',
    league: 'bl1',
  },
  'fussball:bl2': {
    type: 'openligadb-table',
    league: 'bl2',
  },
  'basketball:nba': {
    type: 'espn-nba',
    url: 'https://site.api.espn.com/apis/v2/sports/basketball/nba/standings',
  },
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isValidIsoDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
  const [y, m, d] = value.split('-').map(Number)
  const utc = new Date(Date.UTC(y, m - 1, d))
  return (
    utc.getUTCFullYear() === y &&
    utc.getUTCMonth() === m - 1 &&
    utc.getUTCDate() === d
  )
}

function isValidIsoTimestamp(value) {
  return typeof value === 'string' && value.trim().length > 0 && !Number.isNaN(Date.parse(value))
}

function isValidHttpsUrl(value) {
  if (!isNonEmptyString(value)) return false
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

export function toBerlinDateString(input) {
  if (input === null || input === undefined) return null
  if (typeof input === 'string' && input.trim().length === 0) return null

  try {
    const date = input instanceof Date ? input : new Date(input)
    if (Number.isNaN(date.getTime())) return null

    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Berlin',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    const parts = formatter.formatToParts(date)
    const year = parts.find((p) => p.type === 'year')?.value
    const month = parts.find((p) => p.type === 'month')?.value
    const day = parts.find((p) => p.type === 'day')?.value
    if (!year || !month || !day) return null
    return `${year}-${month}-${day}`
  } catch {
    return null
  }
}

export function formatFreshnessBadge(updatedAt, now = new Date()) {
  if (!isValidIsoTimestamp(updatedAt)) {
    return 'Stand: Unbekannt'
  }
  const updatedBerlin = toBerlinDateString(updatedAt)
  const todayBerlin = toBerlinDateString(now)
  if (!updatedBerlin || !todayBerlin) {
    return 'Stand: Unbekannt'
  }
  if (updatedBerlin === todayBerlin) {
    return 'Stand: Heute'
  }

  const [y, m, d] = todayBerlin.split('-').map(Number)
  const yesterdayBerlin = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
  if (updatedBerlin === yesterdayBerlin) {
    return 'Stand: Gestern'
  }

  const [uy, um, ud] = updatedBerlin.split('-')
  return `Stand: ${ud}.${um}.${uy}`
}

export function computeTournamentStatus(startDate, endDate, now = new Date()) {
  const today = toBerlinDateString(now)
  if (!today || !isValidIsoDateString(startDate) || !isValidIsoDateString(endDate)) {
    return 'upcoming'
  }
  if (today < startDate) return 'upcoming'
  if (today > endDate) return 'completed'
  return 'live'
}

export function parseOpenLigaDbTable(payload) {
  if (!Array.isArray(payload) || payload.length === 0) return null

  const validEntries = []
  for (let i = 0; i < payload.length; i += 1) {
    const entry = payload[i]
    if (!entry || typeof entry !== 'object') continue
    if (!isNonEmptyString(entry.teamName)) continue
    if (
      !Number.isFinite(entry.points) ||
      !Number.isFinite(entry.matches) ||
      !Number.isFinite(entry.won) ||
      !Number.isFinite(entry.draw) ||
      !Number.isFinite(entry.lost) ||
      !Number.isFinite(entry.goalDiff)
    ) {
      continue
    }
    validEntries.push({
      index: i,
      teamName: entry.teamName.trim(),
      points: entry.points,
      matches: entry.matches,
      won: entry.won,
      draw: entry.draw,
      lost: entry.lost,
      goalDiff: entry.goalDiff,
      goals: Number.isFinite(entry.goals) ? entry.goals : 0,
    })
  }

  if (validEntries.length === 0) return null

  validEntries.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points
    if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff
    if (b.goals !== a.goals) return b.goals - a.goals
    return a.index - b.index
  })

  const rows = validEntries.slice(0, 8).map((entry) => {
    const gd = entry.goalDiff >= 0 ? `+${entry.goalDiff}` : `${entry.goalDiff}`
    return {
      name: entry.teamName,
      points: entry.points,
      club: `${entry.matches} Sp. · ${entry.won}S ${entry.draw}U ${entry.lost}N · ${gd}`,
    }
  })

  return { rows, upstreamTimestamp: null }
}

function parseMatchDate(match) {
  if (typeof match?.matchDateTimeUTC === 'string' && match.matchDateTimeUTC.trim().length > 0) {
    const ms = Date.parse(match.matchDateTimeUTC)
    const berlinDate = !Number.isNaN(ms) ? toBerlinDateString(ms) : null
    if (berlinDate) {
      return { berlinDate, sortMs: ms }
    }
    return null
  }

  if (typeof match?.matchDateTime === 'string' && match.matchDateTime.trim().length > 0) {
    const raw = match.matchDateTime.trim()
    const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
    if (hasOffset) {
      const ms = Date.parse(raw)
      const berlinDate = !Number.isNaN(ms) ? toBerlinDateString(ms) : null
      if (berlinDate) {
        return { berlinDate, sortMs: ms }
      }
      return null
    }

    const prefix = raw.slice(0, 10)
    if (!isValidIsoDateString(prefix)) return null
    const parsedTime = Date.parse(`${raw}Z`)
    const sortMs = Number.isNaN(parsedTime) ? Date.parse(`${prefix}T00:00:00Z`) : parsedTime
    return { berlinDate: prefix, sortMs }
  }

  return null
}

function teamDisplayLabel(team) {
  if (!team || typeof team !== 'object') return ''
  if (isNonEmptyString(team.shortName)) return team.shortName.trim()
  if (isNonEmptyString(team.teamName)) return team.teamName.trim()
  return ''
}

export function parseOpenLigaDbMatchday(payload, options = {}) {
  if (!Array.isArray(payload) || payload.length === 0) return null

  const validMatches = []
  for (let i = 0; i < payload.length; i += 1) {
    const match = payload[i]
    if (!match || typeof match !== 'object') continue
    const groupName = isNonEmptyString(match.group?.groupName) ? match.group.groupName.trim() : ''
    if (!groupName) continue

    const parsedDate = parseMatchDate(match)
    if (!parsedDate) continue

    const t1 = teamDisplayLabel(match.team1)
    const t2 = teamDisplayLabel(match.team2)
    if (!t1 || !t2) continue

    validMatches.push({
      index: i,
      groupName,
      berlinDate: parsedDate.berlinDate,
      sortMs: parsedDate.sortMs,
      t1,
      t2,
      leagueName: isNonEmptyString(match.leagueName) ? match.leagueName.trim() : '',
      leagueSeason: Number.isFinite(match.leagueSeason) ? match.leagueSeason : null,
    })
  }

  if (validMatches.length === 0) return null

  validMatches.sort((a, b) => {
    if (a.sortMs !== b.sortMs) return a.sortMs - b.sortMs
    return a.index - b.index
  })

  const targetGroup = validMatches[0].groupName
  const groupMatches = validMatches.filter((m) => m.groupName === targetGroup)

  let startDate = groupMatches[0].berlinDate
  let endDate = groupMatches[0].berlinDate
  for (const m of groupMatches) {
    if (m.berlinDate < startDate) startDate = m.berlinDate
    if (m.berlinDate > endDate) endDate = m.berlinDate
  }

  const first = groupMatches[0]
  const fixture = `${first.t1} – ${first.t2}`
  const subtitle = groupMatches.length > 1 ? `${targetGroup} · u. a. ${fixture}` : `${targetGroup} · ${fixture}`
  const baseTitle = isNonEmptyString(options.baseTitle)
    ? options.baseTitle.trim()
    : first.leagueName || 'Spieltag'
  const title = `${baseTitle} · ${targetGroup}`
  const now = options.now ?? new Date()
  const status = computeTournamentStatus(startDate, endDate, now)

  return {
    title,
    subtitle,
    startDate,
    endDate,
    status,
    leagueSeason: first.leagueSeason,
  }
}

export function parseEspnTennisRankings(payload) {
  const firstRanking = Array.isArray(payload?.rankings) ? payload.rankings[0] : null
  const rawRanks = firstRanking && Array.isArray(firstRanking.ranks) ? firstRanking.ranks : null
  if (!rawRanks) return null

  const valid = []
  for (let i = 0; i < rawRanks.length; i += 1) {
    const entry = rawRanks[i]
    const name = isNonEmptyString(entry?.athlete?.displayName) ? entry.athlete.displayName.trim() : ''
    const points = entry?.points
    if (!name || typeof points !== 'number' || !Number.isFinite(points)) continue
    const rank = typeof entry?.current === 'number' && Number.isFinite(entry.current)
      ? entry.current
      : Number.MAX_SAFE_INTEGER
    valid.push({ index: i, rank, name, points })
  }

  if (valid.length < 5) return null

  valid.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    return a.index - b.index
  })

  const rows = valid.slice(0, 10).map(({ name, points }) => ({ name, points }))

  let upstreamTimestamp = null
  const rawUpdate = firstRanking?.update
  if (typeof rawUpdate === 'string' && rawUpdate.trim().length > 0 && !Number.isNaN(Date.parse(rawUpdate))) {
    upstreamTimestamp = new Date(rawUpdate).toISOString()
  }

  return { rows, upstreamTimestamp }
}

export function parseEspnNbaStandings(payload) {
  if (!Array.isArray(payload?.children)) return null

  const teams = []
  for (const child of payload.children) {
    if (!child || typeof child !== 'object') continue
    const rawConf = String(child.abbreviation ?? child.name ?? '').trim()
    const confShort = /east/i.test(rawConf)
      ? 'East'
      : /west/i.test(rawConf)
        ? 'West'
        : rawConf || 'NBA'

    const entries = child.standings?.entries
    if (!Array.isArray(entries)) continue

    for (const entry of entries) {
      const name = isNonEmptyString(entry?.team?.displayName) ? entry.team.displayName.trim() : ''
      if (!name || !Array.isArray(entry.stats)) continue

      let wins = NaN
      let losses = NaN
      let winPercent = NaN
      for (const stat of entry.stats) {
        if (!stat || typeof stat !== 'object') continue
        if (stat.name === 'wins' && typeof stat.value === 'number' && Number.isFinite(stat.value)) {
          wins = stat.value
        } else if (stat.name === 'losses' && typeof stat.value === 'number' && Number.isFinite(stat.value)) {
          losses = stat.value
        } else if (stat.name === 'winPercent' && typeof stat.value === 'number' && Number.isFinite(stat.value)) {
          winPercent = stat.value
        }
      }

      if (!Number.isFinite(wins) || !Number.isFinite(losses)) continue
      const resolvedWinPct = Number.isFinite(winPercent)
        ? winPercent
        : wins + losses > 0
          ? wins / (wins + losses)
          : 0

      teams.push({
        name,
        wins,
        losses,
        winPercent: resolvedWinPct,
        confShort,
      })
    }
  }

  if (teams.length < 8) return null

  teams.sort((a, b) => {
    if (b.winPercent !== a.winPercent) return b.winPercent - a.winPercent
    if (b.wins !== a.wins) return b.wins - a.wins
    if (a.losses !== b.losses) return a.losses - b.losses
    return a.name.localeCompare(b.name, 'en')
  })

  const rows = teams.slice(0, 8).map((team) => ({
    name: team.name,
    points: team.wins,
    club: `${team.confShort} · ${team.wins}–${team.losses}`,
  }))

  return { rows, upstreamTimestamp: null }
}

export function parseEspnTennisScoreboard(payload, options = {}) {
  if (!Array.isArray(payload?.events) || payload.events.length === 0) return null

  const ev = payload.events[0]
  if (!ev || typeof ev !== 'object') return null

  const title = isNonEmptyString(ev.name) ? ev.name.trim() : ''
  if (!title) return null

  const startDate = isValidIsoTimestamp(ev.date) ? toBerlinDateString(ev.date) : null
  if (!startDate) return null

  let endDate = startDate
  if (ev.endDate !== undefined && ev.endDate !== null && String(ev.endDate).trim() !== '') {
    if (!isValidIsoTimestamp(ev.endDate)) return null
    const parsedEnd = toBerlinDateString(ev.endDate)
    if (!parsedEnd) return null
    endDate = parsedEnd
  }

  if (endDate < startDate) return null

  const now = options.now ?? new Date()
  const status = computeTournamentStatus(startDate, endDate, now)

  const venueName = isNonEmptyString(ev.venue?.displayName) ? ev.venue.displayName.trim() : ''
  const cityName = isNonEmptyString(ev.venue?.address?.city) ? ev.venue.address.city.trim() : ''
  const countryName = isNonEmptyString(ev.venue?.address?.country) ? ev.venue.address.country.trim() : ''
  const cityCountry = [cityName, countryName].filter(Boolean).join(', ')
  const fallbackLocation = isNonEmptyString(options.fallbackLocation) ? options.fallbackLocation.trim() : 'ATP Tour'
  const location = venueName || cityCountry || fallbackLocation

  const subtitleParts = ['ATP Tour']
  if (Number.isFinite(ev.season?.year)) {
    subtitleParts.push(String(ev.season.year))
  }
  if (isNonEmptyString(ev.status?.type?.shortDetail)) {
    subtitleParts.push(ev.status.type.shortDetail.trim())
  }
  const subtitle = subtitleParts.join(' · ')

  let href = 'https://www.atptour.com/en/scores/current'
  if (Array.isArray(ev.links)) {
    for (const link of ev.links) {
      if (isValidHttpsUrl(link?.href)) {
        href = link.href.trim()
        break
      }
    }
  }

  return {
    title,
    subtitle,
    location,
    startDate,
    endDate,
    status,
    href,
  }
}

function sortKeys(value) {
  if (Array.isArray(value)) {
    return value.map(sortKeys)
  }
  if (value !== null && typeof value === 'object') {
    const sorted = {}
    for (const key of Object.keys(value).sort()) {
      if (value[key] !== undefined) {
        sorted[key] = sortKeys(value[key])
      }
    }
    return sorted
  }
  return value
}

export function stableStringify(value) {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`
}

export function validateRankingsDocument(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new Error('RankingsDocument must be an object')
  }
  if (doc.schemaVersion !== 1) {
    throw new Error(`RankingsDocument schemaVersion must be 1, got ${doc.schemaVersion}`)
  }
  if (!doc.sports || typeof doc.sports !== 'object' || Array.isArray(doc.sports)) {
    throw new Error('RankingsDocument.sports must be an object')
  }

  for (const sport of CORE_SPORTS) {
    const entries = doc.sports[sport]
    if (!Array.isArray(entries) || entries.length === 0) {
      throw new Error(`RankingsDocument.sports.${sport} must be a non-empty array`)
    }
  }

  for (const [sport, entries] of Object.entries(doc.sports)) {
    if (!Array.isArray(entries)) {
      throw new Error(`RankingsDocument.sports.${sport} must be an array`)
    }
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') {
        throw new Error(`Invalid ranking entry in ${sport}`)
      }
      for (const field of ['id', 'label', 'category', 'organisation', 'source']) {
        if (!isNonEmptyString(entry[field])) {
          throw new Error(`Ranking ${sport}/${entry.id ?? '?'} missing non-empty ${field}`)
        }
      }
      if (!FETCH_MODES.has(entry.fetchMode)) {
        throw new Error(`Ranking ${sport}/${entry.id} invalid fetchMode: ${entry.fetchMode}`)
      }
      if (!isValidHttpsUrl(entry.href)) {
        throw new Error(`Ranking ${sport}/${entry.id} invalid https href: ${entry.href}`)
      }
      if (!isValidIsoTimestamp(entry.updatedAt)) {
        throw new Error(`Ranking ${sport}/${entry.id} invalid updatedAt: ${entry.updatedAt}`)
      }
      if (entry.sourceUpdatedAt !== undefined && !isValidIsoTimestamp(entry.sourceUpdatedAt)) {
        throw new Error(`Ranking ${sport}/${entry.id} invalid sourceUpdatedAt: ${entry.sourceUpdatedAt}`)
      }
      if (entry.rows !== undefined) {
        if (!Array.isArray(entry.rows) || entry.rows.length === 0) {
          throw new Error(`Ranking ${sport}/${entry.id} rows must be a non-empty array when present`)
        }
        for (const row of entry.rows) {
          if (!row || typeof row !== 'object' || !isNonEmptyString(row.name)) {
            throw new Error(`Ranking ${sport}/${entry.id} contains row with invalid name`)
          }
          if (row.points !== undefined && (typeof row.points !== 'number' || !Number.isFinite(row.points))) {
            throw new Error(`Ranking ${sport}/${entry.id} row "${row.name}" has invalid points`)
          }
          if (row.club !== undefined && typeof row.club !== 'string') {
            throw new Error(`Ranking ${sport}/${entry.id} row "${row.name}" has invalid club`)
          }
        }
      }
    }
  }

  return doc
}

export function validateTournamentsDocument(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new Error('TournamentsDocument must be an object')
  }
  if (doc.schemaVersion !== 1) {
    throw new Error(`TournamentsDocument schemaVersion must be 1, got ${doc.schemaVersion}`)
  }
  if (!Array.isArray(doc.tournaments)) {
    throw new Error('TournamentsDocument.tournaments must be an array')
  }

  const coveredSports = new Set()
  for (const item of doc.tournaments) {
    if (!item || typeof item !== 'object') {
      throw new Error('Tournament entry must be an object')
    }
    for (const field of ['id', 'title', 'subtitle', 'location', 'source']) {
      if (!isNonEmptyString(item[field])) {
        throw new Error(`Tournament ${item.id ?? '?'} missing non-empty ${field}`)
      }
    }
    if (!CORE_SPORTS.includes(item.sport)) {
      throw new Error(`Tournament ${item.id} invalid sport: ${item.sport}`)
    }
    coveredSports.add(item.sport)

    if (!FETCH_MODES.has(item.fetchMode)) {
      throw new Error(`Tournament ${item.id} invalid fetchMode: ${item.fetchMode}`)
    }
    if (!TOURNAMENT_STATUSES.has(item.status)) {
      throw new Error(`Tournament ${item.id} invalid status: ${item.status}`)
    }
    if (!isValidHttpsUrl(item.href)) {
      throw new Error(`Tournament ${item.id} invalid https href: ${item.href}`)
    }
    if (!isValidIsoDateString(item.startDate) || !isValidIsoDateString(item.endDate)) {
      throw new Error(`Tournament ${item.id} invalid startDate/endDate: ${item.startDate}..${item.endDate}`)
    }
    if (item.endDate < item.startDate) {
      throw new Error(`Tournament ${item.id} endDate (${item.endDate}) < startDate (${item.startDate})`)
    }
    if (!isValidIsoTimestamp(item.updatedAt)) {
      throw new Error(`Tournament ${item.id} invalid updatedAt: ${item.updatedAt}`)
    }
    if (item.sourceUpdatedAt !== undefined && !isValidIsoTimestamp(item.sourceUpdatedAt)) {
      throw new Error(`Tournament ${item.id} invalid sourceUpdatedAt: ${item.sourceUpdatedAt}`)
    }
  }

  for (const sport of CORE_SPORTS) {
    if (!coveredSports.has(sport)) {
      throw new Error(`TournamentsDocument missing required core sport: ${sport}`)
    }
  }

  return doc
}

async function fetchJsonWithTimeout(url, fetchImpl, timeoutMs) {
  const signal = AbortSignal.timeout(timeoutMs)
  const response = await fetchImpl(url, {
    signal,
    headers: REQUEST_HEADERS,
  })
  if (!response || !response.ok) {
    return { ok: false, status: response?.status ?? 0, data: null }
  }
  const data = await response.json()
  return { ok: true, status: response.status, data }
}

function applyTimestampUpdate(existing, contentChanged, upstreamTimestamp, nowIso) {
  if (upstreamTimestamp) {
    const existingMs = isValidIsoTimestamp(existing.updatedAt) ? Date.parse(existing.updatedAt) : -Infinity
    const upstreamMs = Date.parse(upstreamTimestamp)
    const shouldBump = contentChanged || upstreamMs > existingMs
    return {
      updatedAt: shouldBump ? upstreamTimestamp : existing.updatedAt,
      sourceUpdatedAt: upstreamTimestamp,
    }
  }

  if (contentChanged || !isValidIsoTimestamp(existing.updatedAt)) {
    return {
      updatedAt: nowIso,
      sourceUpdatedAt: nowIso,
    }
  }

  return {
    updatedAt: existing.updatedAt,
    sourceUpdatedAt: existing.sourceUpdatedAt,
  }
}

function getDefaultBerlinSeason(now) {
  const berlinDate = toBerlinDateString(now)
  if (!berlinDate) return new Date(now).getUTCFullYear()
  const [yStr, mStr] = berlinDate.split('-')
  const year = Number(yStr)
  const month = Number(mStr)
  return month >= 7 ? year : year - 1
}

export async function syncSportsData({
  rankings,
  tournaments,
  now = new Date(),
  fetchImpl = globalThis.fetch,
  offline = false,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const nowDate = now instanceof Date ? now : new Date(now)
  const nowIso = nowDate.toISOString()

  const nextRankings = structuredClone(rankings)
  const nextTournaments = structuredClone(tournaments)

  validateRankingsDocument(nextRankings)
  validateTournamentsDocument(nextTournaments)

  const report = {
    rankings: [],
    tournaments: [],
  }

  const discoveredSeasons = {}

  // 1. Sync tournaments (matchdays run first so leagueSeason can inform OpenLigaDB table season)
  for (let i = 0; i < nextTournaments.tournaments.length; i += 1) {
    const existing = nextTournaments.tournaments[i]

    if (existing.fetchMode === 'curated') {
      const status = computeTournamentStatus(existing.startDate, existing.endDate, nowDate)
      nextTournaments.tournaments[i] = { ...existing, status }
      report.tournaments.push({
        id: existing.id,
        sport: existing.sport,
        fetchMode: 'curated',
        outcome: 'curated',
        updatedAt: existing.updatedAt,
      })
      continue
    }

    if (offline || typeof fetchImpl !== 'function') {
      const status = computeTournamentStatus(existing.startDate, existing.endDate, nowDate)
      nextTournaments.tournaments[i] = { ...existing, status }
      report.tournaments.push({
        id: existing.id,
        sport: existing.sport,
        fetchMode: 'live',
        outcome: 'offline',
        updatedAt: existing.updatedAt,
      })
      continue
    }

    let parsed = null
    let outcome = 'fallback'

    try {
      if (existing.feedId && MATCHDAY_FEED_CONFIG[existing.feedId]) {
        const cfg = MATCHDAY_FEED_CONFIG[existing.feedId]
        const res = await fetchJsonWithTimeout(cfg.url, fetchImpl, timeoutMs)
        if (res.ok) {
          parsed = parseOpenLigaDbMatchday(res.data, {
            now: nowDate,
            baseTitle: cfg.baseTitle,
          })
          if (parsed && Number.isFinite(parsed.leagueSeason)) {
            discoveredSeasons[cfg.leagueKey] = parsed.leagueSeason
          }
        }
      } else if (existing.feedId === 'espn-atp-scoreboard') {
        const res = await fetchJsonWithTimeout(
          'https://site.api.espn.com/apis/site/v2/sports/tennis/atp/scoreboard',
          fetchImpl,
          timeoutMs,
        )
        if (res.ok) {
          parsed = parseEspnTennisScoreboard(res.data, {
            now: nowDate,
            fallbackLocation: existing.location,
          })
        }
      }
    } catch {
      parsed = null
    }

    if (!parsed) {
      const status = computeTournamentStatus(existing.startDate, existing.endDate, nowDate)
      nextTournaments.tournaments[i] = { ...existing, status }
      report.tournaments.push({
        id: existing.id,
        sport: existing.sport,
        fetchMode: 'live',
        outcome: 'fallback',
        updatedAt: existing.updatedAt,
      })
      continue
    }

    const prevComparable = {
      title: existing.title,
      subtitle: existing.subtitle,
      location: existing.location,
      startDate: existing.startDate,
      endDate: existing.endDate,
      href: existing.href,
    }
    const nextComparable = {
      title: parsed.title,
      subtitle: parsed.subtitle,
      location: parsed.location ?? existing.location,
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      href: parsed.href ?? existing.href,
    }
    const contentChanged = stableStringify(prevComparable) !== stableStringify(nextComparable)
    const timestamps = applyTimestampUpdate(existing, contentChanged, null, nowIso)

    const updatedEntry = {
      ...existing,
      ...nextComparable,
      status: parsed.status,
      updatedAt: timestamps.updatedAt,
    }
    if (timestamps.sourceUpdatedAt !== undefined) {
      updatedEntry.sourceUpdatedAt = timestamps.sourceUpdatedAt
    }

    nextTournaments.tournaments[i] = updatedEntry
    outcome = contentChanged ? 'updated' : 'unchanged'
    report.tournaments.push({
      id: existing.id,
      sport: existing.sport,
      fetchMode: 'live',
      outcome,
      updatedAt: updatedEntry.updatedAt,
    })
  }

  // 2. Sync rankings
  const defaultSeason = getDefaultBerlinSeason(nowDate)

  for (const [sport, entries] of Object.entries(nextRankings.sports)) {
    if (!Array.isArray(entries)) continue

    for (let i = 0; i < entries.length; i += 1) {
      const existing = entries[i]
      const key = `${sport}:${existing.id}`

      if (existing.fetchMode === 'curated') {
        report.rankings.push({
          key,
          fetchMode: 'curated',
          outcome: 'curated',
          updatedAt: existing.updatedAt,
        })
        continue
      }

      if (offline || typeof fetchImpl !== 'function') {
        report.rankings.push({
          key,
          fetchMode: 'live',
          outcome: 'offline',
          updatedAt: existing.updatedAt,
        })
        continue
      }

      const cfg = RANKING_LIVE_CONFIG[key]
      if (!cfg) {
        report.rankings.push({
          key,
          fetchMode: 'live',
          outcome: 'fallback',
          updatedAt: existing.updatedAt,
        })
        continue
      }

      let parsed = null
      try {
        if (cfg.type === 'espn-tennis') {
          const res = await fetchJsonWithTimeout(cfg.url, fetchImpl, timeoutMs)
          if (res.ok) {
            parsed = parseEspnTennisRankings(res.data)
          }
        } else if (cfg.type === 'espn-nba') {
          const res = await fetchJsonWithTimeout(cfg.url, fetchImpl, timeoutMs)
          if (res.ok) {
            parsed = parseEspnNbaStandings(res.data)
          }
        } else if (cfg.type === 'openligadb-table') {
          const season = discoveredSeasons[cfg.league] ?? defaultSeason
          const primaryUrl = `https://api.openligadb.de/getbltable/${cfg.league}/${season}`
          const res = await fetchJsonWithTimeout(primaryUrl, fetchImpl, timeoutMs)
          if (res.ok && Array.isArray(res.data) && res.data.length === 0) {
            const fallbackUrl = `https://api.openligadb.de/getbltable/${cfg.league}/${season - 1}`
            const retryRes = await fetchJsonWithTimeout(fallbackUrl, fetchImpl, timeoutMs)
            if (retryRes.ok) {
              parsed = parseOpenLigaDbTable(retryRes.data)
            }
          } else if (res.ok) {
            parsed = parseOpenLigaDbTable(res.data)
          }
        }
      } catch {
        parsed = null
      }

      if (!parsed) {
        report.rankings.push({
          key,
          fetchMode: 'live',
          outcome: 'fallback',
          updatedAt: existing.updatedAt,
        })
        continue
      }

      const contentChanged =
        stableStringify(existing.rows ?? []) !== stableStringify(parsed.rows)
      const timestamps = applyTimestampUpdate(
        existing,
        contentChanged,
        parsed.upstreamTimestamp ?? null,
        nowIso,
      )

      const updatedEntry = {
        ...existing,
        rows: parsed.rows,
        updatedAt: timestamps.updatedAt,
      }
      if (timestamps.sourceUpdatedAt !== undefined) {
        updatedEntry.sourceUpdatedAt = timestamps.sourceUpdatedAt
      }

      entries[i] = updatedEntry
      report.rankings.push({
        key,
        fetchMode: 'live',
        outcome: contentChanged ? 'updated' : 'unchanged',
        updatedAt: updatedEntry.updatedAt,
      })
    }
  }

  validateRankingsDocument(nextRankings)
  validateTournamentsDocument(nextTournaments)

  const rankingsChanged = stableStringify(rankings) !== stableStringify(nextRankings)
  const tournamentsChanged = stableStringify(tournaments) !== stableStringify(nextTournaments)

  return {
    rankings: nextRankings,
    tournaments: nextTournaments,
    report,
    rankingsChanged,
    tournamentsChanged,
    changed: rankingsChanged || tournamentsChanged,
  }
}

async function runCli(argv) {
  const args = new Set(argv)
  const checkMode = args.has('--check')
  const dryRun = args.has('--dry-run')
  const offline = args.has('--offline')
  const timeoutArg = argv.find((a) => a.startsWith('--timeout='))
  const timeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : DEFAULT_TIMEOUT_MS

  const __filename = fileURLToPath(import.meta.url)
  const rootDir = path.resolve(path.dirname(__filename), '..')
  const rankingsPath = path.join(rootDir, 'shared', 'rankings.json')
  const tournamentsPath = path.join(rootDir, 'shared', 'tournaments.json')

  const [rawRankingsText, rawTournamentsText] = await Promise.all([
    fs.readFile(rankingsPath, 'utf8'),
    fs.readFile(tournamentsPath, 'utf8'),
  ])

  const rankingsInput = JSON.parse(rawRankingsText)
  const tournamentsInput = JSON.parse(rawTournamentsText)

  const result = await syncSportsData({
    rankings: rankingsInput,
    tournaments: tournamentsInput,
    now: new Date(),
    fetchImpl: globalThis.fetch,
    offline,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS,
  })

  const nextRankingsText = stableStringify(result.rankings)
  const nextTournamentsText = stableStringify(result.tournaments)

  const rankingsFileChanged = rawRankingsText !== nextRankingsText
  const tournamentsFileChanged = rawTournamentsText !== nextTournamentsText
  const anyFileChanged = rankingsFileChanged || tournamentsFileChanged

  for (const item of result.report.rankings) {
    console.log(`[ranking] ${item.key}: ${item.outcome} (${item.updatedAt})`)
  }
  for (const item of result.report.tournaments) {
    console.log(`[tournament] ${item.sport}/${item.id}: ${item.outcome} (${item.updatedAt})`)
  }
  console.log(
    `Summary: rankings=${rankingsFileChanged ? 'changed' : 'unchanged'}, tournaments=${tournamentsFileChanged ? 'changed' : 'unchanged'}`,
  )

  if (checkMode) {
    if (anyFileChanged) {
      console.error('Check failed: shared/rankings.json or shared/tournaments.json is out of date.')
      process.exitCode = 1
      return
    }
    return
  }

  if (dryRun) {
    return
  }

  if (rankingsFileChanged) {
    await fs.writeFile(rankingsPath, nextRankingsText, 'utf8')
  }
  if (tournamentsFileChanged) {
    await fs.writeFile(tournamentsPath, nextTournamentsText, 'utf8')
  }
}

function isExecutedAsMain() {
  if (typeof process === 'undefined' || !Array.isArray(process.argv) || !process.argv[1]) {
    return false
  }
  let resolvedArgv = path.resolve(process.argv[1])
  try {
    resolvedArgv = realpathSync(process.argv[1])
  } catch {
    resolvedArgv = path.resolve(process.argv[1])
  }
  return (
    pathToFileURL(resolvedArgv).href === import.meta.url ||
    pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
  )
}

if (isExecutedAsMain()) {
  runCli(process.argv.slice(2)).catch((error) => {
    console.error('Sports sync failed:', error instanceof Error ? error.message : error)
    process.exitCode = 2
  })
}
