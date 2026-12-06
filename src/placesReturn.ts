import { cities, type City, type VenueTag } from './discoveryData'
import type { Sport } from './sports'

export const placesHash = '#sportstaetten'
const storageKey = 'sporty.places-return.v1'

export type PlaceFilter = 'all' | 'club' | VenueTag

export type PlacesView = {
  sport: Sport | null
  city: City
  query: string
  filter: PlaceFilter
  venueId: string
}

export function readPlacesView(): PlacesView | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') as PlacesView | null
    return stored && cities.includes(stored.city) && typeof stored.query === 'string' && typeof stored.venueId === 'string'
      ? stored : null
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
