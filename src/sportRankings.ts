import rawRankings from '../shared/rankings.json'
import rawTournaments from '../shared/tournaments.json'
import type { Sport } from './sports'

export type FetchMode = 'live' | 'curated'

export interface RankingRow {
  name: string
  points?: number
  club?: string
}

export interface Ranking {
  id: string
  label: string
  category: string
  organisation: string
  source: string
  href: string
  fetchMode: FetchMode
  updatedAt: string
  sourceUpdatedAt?: string
  metricLabel?: string
  date?: string
  rows?: readonly RankingRow[]
}

export interface RankingsDocument {
  schemaVersion: 1
  sports: {
    tennis: readonly Ranking[]
    bjj: readonly Ranking[]
    fussball: readonly Ranking[]
    laufen: readonly Ranking[]
    basketball: readonly Ranking[]
    schwimmen?: readonly Ranking[]
    klettern?: readonly Ranking[]
  }
}

export type CoreTournamentSport = 'tennis' | 'bjj' | 'fussball' | 'laufen' | 'basketball'
export type TournamentStatus = 'live' | 'upcoming' | 'completed'

export interface Tournament {
  id: string
  sport: CoreTournamentSport
  title: string
  subtitle: string
  location: string
  startDate: string
  endDate: string
  status: TournamentStatus
  source: string
  href: string
  fetchMode: FetchMode
  updatedAt: string
  sourceUpdatedAt?: string
  feedId?: string
}

export interface TournamentsDocument {
  schemaVersion: 1
  tournaments: readonly Tournament[]
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const BERLIN_DATE_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const TOURNAMENT_DATE_FORMAT = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

function formatPartsToIsoDate(parts: Intl.DateTimeFormatPart[]): string | null {
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  const day = parts.find((part) => part.type === 'day')?.value
  if (!year || !month || !day) return null
  return `${year}-${month}-${day}`
}

export function toBerlinDateString(date: Date | string): string | null {
  if (date instanceof Date) {
    if (Number.isNaN(date.getTime())) return null
    return formatPartsToIsoDate(BERLIN_DATE_FORMAT.formatToParts(date))
  }
  if (typeof date !== 'string') return null
  const trimmed = date.trim()
  if (!trimmed) return null
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return null
  return formatPartsToIsoDate(BERLIN_DATE_FORMAT.formatToParts(parsed))
}

export function formatFreshnessBadge(updatedAt: string, now: Date = new Date()): string {
  const updatedBerlin = toBerlinDateString(updatedAt)
  if (!updatedBerlin) return 'Stand: Unbekannt'

  const todayBerlin = toBerlinDateString(now) ?? toBerlinDateString(new Date())
  if (todayBerlin) {
    if (updatedBerlin === todayBerlin) return 'Stand: Heute'

    const [y, m, d] = todayBerlin.split('-').map(Number)
    const yesterdayBerlin = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
    if (updatedBerlin === yesterdayBerlin) return 'Stand: Gestern'
  }

  const [year, month, day] = updatedBerlin.split('-')
  return `Stand: ${day}.${month}.${year}`
}

export function computeTournamentStatus(
  startDate: string,
  endDate: string,
  now: Date = new Date(),
): TournamentStatus {
  const todayBerlin = toBerlinDateString(now) ?? toBerlinDateString(new Date())
  if (!todayBerlin || !ISO_DATE_RE.test(startDate) || !ISO_DATE_RE.test(endDate)) {
    return 'upcoming'
  }
  if (todayBerlin < startDate) return 'upcoming'
  if (todayBerlin > endDate) return 'completed'
  return 'live'
}

export function tournamentStatusLabel(status: TournamentStatus): string {
  switch (status) {
    case 'live':
      return 'Läuft heute'
    case 'upcoming':
      return 'Demnächst'
    case 'completed':
      return 'Beendet'
  }
}

function formatIsoDateDe(date: string): string {
  if (!ISO_DATE_RE.test(date)) return date
  const parsed = new Date(`${date}T12:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return date
  return TOURNAMENT_DATE_FORMAT.format(parsed)
}

export function formatTournamentDateRange(startDate: string, endDate: string): string {
  const start = formatIsoDateDe(startDate)
  if (!endDate || endDate === startDate) return start
  const end = formatIsoDateDe(endDate)
  return `${start} – ${end}`
}

const STATUS_ORDER: Record<TournamentStatus, number> = {
  live: 0,
  upcoming: 1,
  completed: 2,
}

export function sortTournaments(items: readonly Tournament[], now: Date = new Date()): Tournament[] {
  return items
    .map((item) => ({
      ...item,
      status: computeTournamentStatus(item.startDate, item.endDate, now),
    }))
    .sort((a, b) => {
      const statusDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
      if (statusDiff !== 0) return statusDiff
      if (a.status === 'completed') {
        const endDiff = b.endDate.localeCompare(a.endDate)
        if (endDiff !== 0) return endDiff
        const startDiff = b.startDate.localeCompare(a.startDate)
        if (startDiff !== 0) return startDiff
      } else {
        const startDiff = a.startDate.localeCompare(b.startDate)
        if (startDiff !== 0) return startDiff
        const endDiff = a.endDate.localeCompare(b.endDate)
        if (endDiff !== 0) return endDiff
      }
      return a.title.localeCompare(b.title, 'de')
    })
}

const rankingsDoc = rawRankings as unknown as RankingsDocument
const rankingsSports = rankingsDoc.sports

export const rankingsBySport: Readonly<Partial<Record<Sport, readonly Ranking[]>>> = {
  tennis: rankingsSports.tennis,
  bjj: rankingsSports.bjj,
  fussball: rankingsSports.fussball,
  laufen: rankingsSports.laufen,
  basketball: rankingsSports.basketball,
  ...(rankingsSports.schwimmen ? { schwimmen: rankingsSports.schwimmen } : {}),
  ...(rankingsSports.klettern ? { klettern: rankingsSports.klettern, bouldern: rankingsSports.klettern } : {}),
}

const tournamentsDoc = rawTournaments as unknown as TournamentsDocument

export const tournaments: readonly Tournament[] = tournamentsDoc.tournaments

export const tournamentsBySport: Readonly<Partial<Record<Sport, readonly Tournament[]>>> = tournaments.reduce<
  Partial<Record<Sport, Tournament[]>>
>((acc, item) => {
  const list = acc[item.sport] ?? []
  list.push(item)
  acc[item.sport] = list
  return acc
}, {})
