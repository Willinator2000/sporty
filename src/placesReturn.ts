import { cities, type City, type VenueAccess, type VenueTag } from './discoveryData'
import type { Sport } from './sports'

export const placesHash = '#sportstaetten'
const storageKey = 'sporty.places-return.v1'

export type PlaceAccessFilter = 'all' | VenueAccess
export type PlaceFilter = PlaceAccessFilter | VenueTag
export type PlacesViewMode = 'list' | 'map'

export type PlacesView = {
  sport: Sport | null
  city: City
  query: string
  filter: PlaceFilter
  viewMode: PlacesViewMode
  venueId: string
}

export type PlacesReturnState = PlacesView

const validFilters = new Set<string>([
  'all', 'free', 'club', 'bookable',
  'Halle', 'Draußen', 'Gi', 'No-Gi', 'Open Mat', 'Probetraining', 'Kleinfeld', 'Freiplatz', 'Laufbahn',
])

export function accessBadgeLabel(access: VenueAccess): string {
  switch (access) {
    case 'free':
      return 'Kostenlos'
    case 'club':
      return 'Verein'
    case 'bookable':
      return 'Platz buchbar'
  }
}

export function readPlacesView(): PlacesView | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') as Partial<PlacesView> | null
    if (!raw || typeof raw !== 'object') return null
    if (!raw.city || !cities.includes(raw.city)) return null
    if (typeof raw.query !== 'string' || typeof raw.venueId !== 'string') return null
    const filter: PlaceFilter = typeof raw.filter === 'string' && validFilters.has(raw.filter)
      ? raw.filter as PlaceFilter
      : 'all'
    const viewMode: PlacesViewMode = raw.viewMode === 'map' || raw.viewMode === 'list' ? raw.viewMode : 'list'
    const sport: Sport | null = typeof raw.sport === 'string' && raw.sport.length > 0 ? raw.sport : null
    return {
      sport,
      city: raw.city,
      query: raw.query,
      filter,
      viewMode,
      venueId: raw.venueId,
    }
  } catch {
    return null
  }
}

export function rememberPlacesView(view: PlacesView) {
  try { sessionStorage.setItem(storageKey, JSON.stringify(view)) } catch { /* The form still opens without storage. */ }
  const url = new URL(location.href)
  url.hash = placesHash
  history.replaceState(history.state, '', url.href)
}
