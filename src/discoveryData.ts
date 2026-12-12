import rawVenues from '../shared/venues.json'
import type { Sport } from './sports'

export const cities = ['Berlin', 'London', 'Paris', 'Barcelona', 'New York', 'São Paulo', 'Tokyo'] as const
export type City = typeof cities[number]

export const cityCenters: Record<City, [number, number]> = {
  Berlin: [52.52, 13.405], London: [51.507, -0.128], Paris: [48.857, 2.352],
  Barcelona: [41.387, 2.17], 'New York': [40.713, -74.006],
  'São Paulo': [-23.55, -46.633], Tokyo: [35.676, 139.65],
}

export const sourceCheckDate = '10.12.2026'
export const berlinFacilities = 'https://sportstaetten.berlin.de/'
export const berlinAddressSource = 'https://daten.berlin.de/datensaetze/adressen-berlin-wfs-634ab8ba'

export type VenueAccess = 'free' | 'club' | 'bookable'

export type VenueTag =
  | 'Halle'
  | 'Draußen'
  | 'Gi'
  | 'No-Gi'
  | 'Open Mat'
  | 'Probetraining'
  | 'Kleinfeld'
  | 'Freiplatz'
  | 'Laufbahn'

export type Venue = {
  id: string
  name: string
  sports: readonly Sport[]
  city: City
  district: string
  address: string
  position: [number, number]
  access: VenueAccess
  description: string
  tags: readonly VenueTag[]
  source: string
  booking?: { href: string; label: string }
  club?: boolean
  courtCount?: number
  verified?: boolean
  osmId?: string
}

const validAccess = new Set<VenueAccess>(['free', 'club', 'bookable'])
const validCities = new Set<City>(cities)
const validTags = new Set<VenueTag>([
  'Halle', 'Draußen', 'Gi', 'No-Gi', 'Open Mat', 'Probetraining', 'Kleinfeld', 'Freiplatz', 'Laufbahn',
])

type RawVenue = (typeof rawVenues)[number]

function toVenue(entry: RawVenue): Venue {
  if (!validCities.has(entry.city as City)) {
    throw new Error(`Unsupported venue city: ${entry.city}`)
  }
  if (!validAccess.has(entry.access as VenueAccess)) {
    throw new Error(`Unsupported venue access: ${entry.access}`)
  }
  if (entry.position.length !== 2) {
    throw new Error(`Invalid venue coordinates for ${entry.id}`)
  }
  const tags = entry.tags.map((tag) => {
    if (!validTags.has(tag as VenueTag)) {
      throw new Error(`Unsupported venue tag "${tag}" on ${entry.id}`)
    }
    return tag as VenueTag
  })
  const position: [number, number] = [entry.position[0], entry.position[1]]
  return {
    id: entry.id,
    name: entry.name,
    sports: entry.sports,
    city: entry.city as City,
    district: entry.district,
    address: entry.address,
    position,
    access: entry.access as VenueAccess,
    description: entry.description,
    tags,
    source: entry.source,
    ...('booking' in entry && entry.booking ? { booking: entry.booking } : {}),
    ...('club' in entry && typeof entry.club === 'boolean' ? { club: entry.club } : {}),
  }
}

// Locations are official Berlin address points. Programme and booking details come from the operators.
export const venues: readonly Venue[] = rawVenues.map(toVenue)

export function venuesForCity(city: City, sport?: Sport | null): Venue[] {
  return venues.filter((venue) => venue.city === city && (!sport || venue.sports.includes(sport)))
}

export type Equipment = {
  id: string
  sport: 'tennis' | 'bjj'
  name: string
  label: string
  type: 'racket' | 'ball' | 'shoe' | 'grip' | 'gi' | 'shirt' | 'shorts'
  description: string
  vendor: string
  href: string
}

export const equipment: readonly Equipment[] = [
  { id: 'tennis-essential', sport: 'tennis', name: 'Essential Tennisschläger', label: 'Schläger', type: 'racket',
    description: 'Besaiteter Freizeitschläger für erwachsene Einsteiger.', vendor: 'Decathlon',
    href: 'https://www.decathlon.de/p/tennisschlager-erwachsene-essential-grau-blau/347893/c364m8808879' },
  { id: 'tennis-tb160', sport: 'tennis', name: 'Artengo TB160 · 3 Stück', label: 'Tennisbälle', type: 'ball',
    description: 'Drucklose Trainingsbälle für den Einstieg.', vendor: 'Decathlon',
    href: 'https://www.decathlon.de/p/tennisbaelle-tb160-3-gelb/327414/m8600512' },
  { id: 'tennis-asics-clay', sport: 'tennis', name: 'ASICS GEL-DEDICATE 9 CLAY', label: 'Sandplatzschuhe', type: 'shoe',
    description: 'Tennisschuh mit Sandplatzprofil und seitlicher Stabilität.', vendor: 'ASICS',
    href: 'https://www.asics.com/de/de-de/gel-dedicate-9-clay/p/1042A314-101.html' },
  { id: 'tennis-overgrip', sport: 'tennis', name: 'Wilson Pro Overgrip', label: 'Griffbänder', type: 'grip',
    description: 'Drei Griffbänder, um die äußere Grifffläche zu erneuern.', vendor: 'Tennis-Point',
    href: 'https://www.tennis-point.de/products/wilson-pro-overgrip-3er-pack-weiss-00766201605000' },
  { id: 'bjj-white-450', sport: 'bjj', name: 'BJJ-Kimono 450 g/m²', label: 'Gi', type: 'gi',
    description: 'Weißer Pearl-Weave-Gi mit verstärkten Partien und Größentabelle.', vendor: 'Decathlon',
    href: 'https://www.decathlon.de/p/kimono-brasilianisches-jiu-jitsu-450-g-m2-weiss/306318/c227m8920529' },
  { id: 'bjj-asami', sport: 'bjj', name: 'Asami Damen-BJJ-Gi', label: 'Gi', type: 'gi',
    description: 'Weißer Pearl-Weave-Gi im Damenschnitt.', vendor: 'Ground Game',
    href: 'https://groundgame.com/en-eu/products/womens-bjj-gi-asami-white' },
  { id: 'bjj-rashguard', sport: 'bjj', name: 'Langarm-Rashguard für Grappling', label: 'No-Gi', type: 'shirt',
    description: 'Eng anliegendes Langarmshirt für das No-Gi-Training.', vendor: 'Decathlon',
    href: 'https://www.decathlon.de/p/langarmshirt-rashguard-mma-grappling-herren-schwarz-gelb/367636/c382c347m8950090' },
  { id: 'bjj-shorts', sport: 'bjj', name: 'Strapazierfähige MMA-Shorts', label: 'No-Gi', type: 'shorts',
    description: 'Grappling-Shorts ohne Taschen und mit Stretch im Schritt.', vendor: 'Decathlon',
    href: 'https://www.decathlon.de/p/mma-shortsherren-strapazierfahig-schwarz-gelb/359594/c381c347m8920250' },
]
