import groups from '../shared/sport-groups.json'

export type Sport = string
export type FeaturedSport = 'tennis' | 'bjj'
export const coreRoundSports = ['tennis', 'bjj', 'fussball', 'laufen', 'basketball'] as const
export type CoreRoundSport = typeof coreRoundSports[number]

export interface SportInfo {
  id: Sport
  label: string
  category: string
  aliases?: string
}

export type SportCategory = keyof typeof groups
export type CatalogSportId = { [Category in SportCategory]: keyof typeof groups[Category] }[SportCategory]

export const sportsCatalog: SportInfo[] = Object.entries(groups).flatMap(([category, sports]) =>
  Object.entries<{ label: string; aliases?: string }>(sports)
    .map(([id, { label, aliases }]) => ({ id, label, category, aliases })),
)
export const sportCategories = Object.keys(groups)
export const popularSports = ['tennis', 'bjj', 'fussball', 'laufen', 'krafttraining', 'basketball', 'schwimmen', 'padel']
const catalogById = new Map(sportsCatalog.map((sport) => [sport.id, sport]))
const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll('ß', 'ss').replace(/[^a-z0-9]+/g, ' ').trim()

export function isFeaturedSport(sport: Sport | null | undefined): sport is FeaturedSport {
  return sport === 'tennis' || sport === 'bjj'
}

export function isCoreRoundSport(sport: Sport | null | undefined): sport is CoreRoundSport {
  return sport === 'tennis' || sport === 'bjj' || sport === 'fussball' || sport === 'laufen' || sport === 'basketball'
}

export function describeSport(id: Sport): SportInfo {
  const known = catalogById.get(id)
  if (known) return known
  const label = id.startsWith('custom:') ? id.slice('custom:'.length) : id
  return { id, label, category: 'Weitere Sportarten' }
}

export function searchSports(query: string, category: string): SportInfo[] {
  const terms = normalize(query).split(' ').filter(Boolean)
  return sportsCatalog.filter((sport) => {
    if (category && sport.category !== category) return false
    const search = normalize([sport.label, sport.aliases, sport.category].filter(Boolean).join(' '))
    return terms.every((term) => search.includes(term))
  })
}

export function customSportId(label: string): Sport | null {
  const title = label.trim().replace(/\s+/g, ' ')
  if (title.length < 2 || title.length > 60) return null
  const existing = sportsCatalog.find((sport) => normalize(sport.label) === normalize(title))
  return existing?.id ?? 'custom:' + title
}
