import type { TrophyShape } from './trophyScene'
import rawCatalog from '../shared/trophies.json' with { type: 'json' }

const australianOpen = 'https://ausopen.com/articles/news/mystery-missing-lid-stories-ao-trophies'
const rolandGarros = 'https://www.rolandgarros.com/en-us/page/roland-garros-the-trophies-french-open-winners'
const wimbledon = 'https://www.wimbledon.com/en_GB/trophies'
const usOpen = 'https://www.usopen.org/en_US/news/articles/2026-09-12/who_won_the_2026_us_open.html'

export const officialTrophies = [
  { id: 'ao-men-2026', sport: 'tennis', title: 'Australian Open 2026', division: 'Herren-Einzel', original: 'Norman Brookes Challenge Cup', shape: 'ao-men', source: 'Tennis Australia', host: 'ausopen.com', reference: australianOpen },
  { id: 'ao-women-2026', sport: 'tennis', title: 'Australian Open 2026', division: 'Damen-Einzel', original: 'Daphne Akhurst Memorial Cup', shape: 'ao-women', source: 'Tennis Australia', host: 'ausopen.com', reference: australianOpen },
  { id: 'rg-men-2026', sport: 'tennis', title: 'Roland-Garros 2026', division: 'Herren-Einzel', original: 'Coupe des Mousquetaires', shape: 'rg-men', source: 'FFT', host: 'rolandgarros.com', reference: rolandGarros },
  { id: 'rg-women-2026', sport: 'tennis', title: 'Roland-Garros 2026', division: 'Damen-Einzel', original: 'Coupe Suzanne-Lenglen', shape: 'rg-women', source: 'FFT', host: 'rolandgarros.com', reference: rolandGarros },
  { id: 'wimbledon-men-2026', sport: 'tennis', title: 'Wimbledon 2026', division: 'Herren-Einzel', original: 'Gentlemen’s Singles Trophy', shape: 'wimbledon-men', source: 'AELTC', host: 'wimbledon.com', reference: wimbledon },
  { id: 'wimbledon-women-2026', sport: 'tennis', title: 'Wimbledon 2026', division: 'Damen-Einzel', original: 'Venus Rosewater Dish', shape: 'wimbledon-women', source: 'AELTC', host: 'wimbledon.com', reference: wimbledon },
  { id: 'us-men-2026', sport: 'tennis', title: 'US Open 2026', division: 'Herren-Einzel', original: 'US Open Men’s Singles Trophy', shape: 'us-men', source: 'USTA', host: 'usopen.org', reference: usOpen },
  { id: 'us-women-2026', sport: 'tennis', title: 'US Open 2026', division: 'Damen-Einzel', original: 'US Open Women’s Singles Trophy', shape: 'us-women', source: 'USTA', host: 'usopen.org', reference: usOpen },
  { id: 'world-cup-2026', sport: 'fussball', title: 'FIFA-Weltmeisterschaft 2026', division: 'Herren · Nationalmannschaft', original: 'FIFA World Cup Trophy', shape: 'world-cup', source: 'FIFA', host: 'fifa.com', reference: 'https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/april-1--wc-countdown-74-days-to-go-2934121' },
] as const

export type CoreTrophySport = 'tennis' | 'bjj' | 'fussball' | 'laufen' | 'basketball'
export type EditionStatus = 'awarded' | 'cancelled' | 'no-edition' | 'pending' | 'unverified'

export interface HistoricalEdition {
  year: number
  status: EditionStatus
  winner: string | null
  detail?: string
  note?: string
  source: string
  host: string
  reference: string
}

export interface HistoricalCompetition {
  id: string
  sport: CoreTrophySport
  title: string
  division: string
  original: string
  shape: TrophyShape
  cadence: 'annual' | 'quadrennial'
  source: string
  host: string
  reference: string
  editions: HistoricalEdition[]
}

export interface HistoricalTrophiesDocument {
  schemaVersion: 1
  minYear: 2000
  maxYear: 2026
  competitions: HistoricalCompetition[]
}

export const HISTORICAL_MIN_YEAR = 2000
export const HISTORICAL_MAX_YEAR = 2026
export const WORLD_CUP_YEARS: ReadonlySet<number> = new Set([2002, 2006, 2010, 2014, 2018, 2022, 2026])
export const historicalSports: readonly CoreTrophySport[] = ['tennis', 'bjj', 'fussball', 'laufen', 'basketball']

const CORE_SPORT_SET: ReadonlySet<string> = new Set(historicalSports)
const EDITION_STATUS_SET: ReadonlySet<string> = new Set(['awarded', 'cancelled', 'no-edition', 'pending', 'unverified'])
const VALID_TROPHY_SHAPES: ReadonlySet<string> = new Set([
  'cup',
  'shield',
  'medal',
  'atp-finals',
  'pan-medal',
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
  'gamification-medal',
  'host-trophy',
  'certificate',
])
const KEBAB_CASE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requireNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${label} muss ein nicht-leerer Text sein.`)
  }
  return value.trim()
}

function validateHttpsReference(reference: unknown, hostValue: unknown, label: string): { host: string; reference: string } {
  const host = requireNonEmptyString(hostValue, `${label}.host`).toLowerCase()
  if (host.includes('/') || host.includes(':') || /\s/.test(host) || !host.includes('.')) {
    throw new Error(`${label}.host (${host}) ist keine gültige Domain.`)
  }
  const refRaw = requireNonEmptyString(reference, `${label}.reference`)
  let parsed: URL
  try {
    parsed = new URL(refRaw)
  } catch {
    throw new Error(`${label}.reference ist keine gültige URL.`)
  }
  if (parsed.protocol !== 'https:' || !refRaw.startsWith('https://') || parsed.username || parsed.password) {
    throw new Error(`${label}.reference muss eine HTTPS-URL ohne Zugangsdaten sein.`)
  }
  const hostname = parsed.hostname.toLowerCase()
  if (hostname !== host && !hostname.endsWith('.' + host)) {
    throw new Error(`${label}.reference (${hostname}) passt nicht zu host (${host}).`)
  }
  return { host, reference: parsed.href }
}

function isValidTrophyShape(value: unknown): value is TrophyShape {
  return typeof value === 'string' && VALID_TROPHY_SHAPES.has(value)
}

function validateEdition(raw: unknown, competitionId: string, cadence: 'annual' | 'quadrennial', expectedYear: number): HistoricalEdition {
  const label = `competition[${competitionId}].edition[${expectedYear}]`
  if (!isRecord(raw)) {
    throw new Error(`${label} muss ein Objekt sein.`)
  }
  if (!Number.isInteger(raw.year) || raw.year !== expectedYear) {
    throw new Error(`${label}: erwartet Jahr ${expectedYear}, erhalten ${String(raw.year)}.`)
  }
  const year = raw.year as number
  if (typeof raw.status !== 'string' || !EDITION_STATUS_SET.has(raw.status)) {
    throw new Error(`${label}: ungültiger Status ${String(raw.status)}.`)
  }
  const status = raw.status as EditionStatus

  let winner: string | null = null
  if (status === 'awarded') {
    winner = requireNonEmptyString(raw.winner, `${label}.winner`)
  } else {
    if (raw.winner !== null) {
      throw new Error(`${label}: winner muss bei Status "${status}" null sein.`)
    }
    requireNonEmptyString(raw.note, `${label}.note`)
  }

  if (cadence === 'quadrennial') {
    if (!WORLD_CUP_YEARS.has(year)) {
      if (status !== 'no-edition' || winner !== null) {
        throw new Error(`${label}: Nicht-Turnierjahr im 4-Jahres-Zyklus muss status="no-edition" und winner=null haben.`)
      }
    } else if (status === 'no-edition') {
      throw new Error(`${label}: Turnierjahr im 4-Jahres-Zyklus darf nicht status="no-edition" haben.`)
    }
  }

  const source = requireNonEmptyString(raw.source, `${label}.source`)
  const { host, reference } = validateHttpsReference(raw.reference, raw.host, label)
  const detail = raw.detail === undefined ? undefined : requireNonEmptyString(raw.detail, `${label}.detail`)
  const note = raw.note === undefined ? undefined : requireNonEmptyString(raw.note, `${label}.note`)

  return {
    year,
    status,
    winner,
    ...(detail !== undefined ? { detail } : {}),
    ...(note !== undefined ? { note } : {}),
    source,
    host,
    reference,
  }
}

export function validateHistoricalCatalog(doc: unknown): HistoricalTrophiesDocument {
  if (!isRecord(doc)) {
    throw new Error('Historischer Trophäen-Katalog muss ein Objekt sein.')
  }
  if (doc.schemaVersion !== 1) {
    throw new Error(`Ungültige schemaVersion: ${String(doc.schemaVersion)}.`)
  }
  if (doc.minYear !== HISTORICAL_MIN_YEAR || doc.maxYear !== HISTORICAL_MAX_YEAR) {
    throw new Error(`Ungültiger Jahresbereich ${String(doc.minYear)}..${String(doc.maxYear)}.`)
  }
  if (!Array.isArray(doc.competitions) || doc.competitions.length === 0) {
    throw new Error('competitions muss ein nicht-leeres Array sein.')
  }

  const seenIds = new Set<string>()
  const seenSports = new Set<CoreTrophySport>()
  const expectedCount = HISTORICAL_MAX_YEAR - HISTORICAL_MIN_YEAR + 1
  const competitions: HistoricalCompetition[] = []

  for (const rawComp of doc.competitions) {
    if (!isRecord(rawComp)) {
      throw new Error('Jeder Wettbewerb muss ein Objekt sein.')
    }
    const id = requireNonEmptyString(rawComp.id, 'competition.id')
    if (!KEBAB_CASE_ID.test(id)) {
      throw new Error(`Wettbewerbs-ID "${id}" muss kebab-case sein.`)
    }
    if (seenIds.has(id)) {
      throw new Error(`Doppelte Wettbewerbs-ID "${id}".`)
    }
    seenIds.add(id)

    if (typeof rawComp.sport !== 'string' || !CORE_SPORT_SET.has(rawComp.sport)) {
      throw new Error(`competition[${id}].sport (${String(rawComp.sport)}) ist keine unterstützte Kernsportart.`)
    }
    const sport = rawComp.sport as CoreTrophySport
    seenSports.add(sport)

    const title = requireNonEmptyString(rawComp.title, `competition[${id}].title`)
    const division = requireNonEmptyString(rawComp.division, `competition[${id}].division`)
    const original = requireNonEmptyString(rawComp.original, `competition[${id}].original`)
    const source = requireNonEmptyString(rawComp.source, `competition[${id}].source`)
    const { host, reference } = validateHttpsReference(rawComp.reference, rawComp.host, `competition[${id}]`)

    if (!isValidTrophyShape(rawComp.shape)) {
      throw new Error(`competition[${id}].shape (${String(rawComp.shape)}) ist keine unterstützte Trophäen-Form.`)
    }
    if (rawComp.cadence !== 'annual' && rawComp.cadence !== 'quadrennial') {
      throw new Error(`competition[${id}].cadence (${String(rawComp.cadence)}) muss "annual" oder "quadrennial" sein.`)
    }
    const cadence = rawComp.cadence

    if (!Array.isArray(rawComp.editions) || rawComp.editions.length !== expectedCount) {
      throw new Error(`competition[${id}].editions muss exakt ${expectedCount} Jahre (${HISTORICAL_MIN_YEAR}..${HISTORICAL_MAX_YEAR}) abdecken.`)
    }

    const seenYears = new Set<number>()
    const editions: HistoricalEdition[] = []
    for (let index = 0; index < expectedCount; index++) {
      const expectedYear = HISTORICAL_MIN_YEAR + index
      const rawEdition = rawComp.editions[index]
      if (isRecord(rawEdition) && typeof rawEdition.year === 'number') {
        if (seenYears.has(rawEdition.year)) {
          throw new Error(`competition[${id}]: doppeltes Jahr ${rawEdition.year}.`)
        }
        seenYears.add(rawEdition.year)
      }
      editions.push(validateEdition(rawEdition, id, cadence, expectedYear))
    }

    competitions.push({
      id,
      sport,
      title,
      division,
      original,
      shape: rawComp.shape,
      cadence,
      source,
      host,
      reference,
      editions,
    })
  }

  for (const requiredSport of historicalSports) {
    if (!seenSports.has(requiredSport)) {
      throw new Error(`Pflicht-Sportart "${requiredSport}" fehlt im historischen Katalog.`)
    }
  }

  return {
    schemaVersion: 1,
    minYear: HISTORICAL_MIN_YEAR,
    maxYear: HISTORICAL_MAX_YEAR,
    competitions,
  }
}

export const historicalCatalog: HistoricalTrophiesDocument = validateHistoricalCatalog(rawCatalog as unknown)
export const historicalCompetitions: readonly HistoricalCompetition[] = historicalCatalog.competitions

const competitionsById = new Map<string, HistoricalCompetition>(
  historicalCompetitions.map((competition) => [competition.id, competition]),
)

export function competitionsForSport(sport: CoreTrophySport): readonly HistoricalCompetition[] {
  return historicalCompetitions.filter((competition) => competition.sport === sport)
}

export function editionForYear(competitionId: string, year: number): HistoricalEdition | undefined {
  return competitionsById.get(competitionId)?.editions.find((edition) => edition.year === year)
}
