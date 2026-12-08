import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react'
import { Compass, ExternalLink, Globe2, MapPin, Plus, Search } from 'lucide-react'
import { withRoundsReturn } from '../pilot/src/data'
import { berlinAddressSource, berlinFacilities, cities, sourceCheckDate, venues, type City, type Venue } from './discoveryData'
import { rememberPlacesView, type PlaceFilter, type PlacesView } from './placesReturn'
import { describeSport, isFeaturedSport, type Sport } from './sports'
import { getSportPresentation } from './sportPersonalization'
import './verifiedDiscovery.css'

const SportMap = lazy(() => import('./SportMap'))

export function CitySelect({ city, onChange }: { city: City; onChange: (city: City) => void }) {
  return <label className="spx-city">
    <Globe2 size={15} />
    <select aria-label="Stadt" value={city} onChange={(event) => onChange(event.target.value as City)}>
      {cities.map((name) => <option key={name}>{name}</option>)}
    </select>
  </label>
}

function routeTo({ position: [latitude, longitude] }: Venue) {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`
}

function VenueDetails({ venue, sport, roundsPath, onPlan }: {
  venue: Venue
  sport: Sport | null
  roundsPath?: string
  onPlan: () => void
}) {
  const roundSports = venue.sports.filter(isFeaturedSport).filter((item) => !sport || sport === item)
  return <div className="spx-venue-details">
    <address>{venue.address}</address>
    <p>{venue.description}</p>
    {venue.tags.length > 0 && <div className="spx-venue-tags">{venue.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
    <div className="spx-venue-actions">
      {venue.booking && <a className="spx-compact" href={venue.booking.href} target="_blank" rel="noopener noreferrer">{venue.booking.label} <ExternalLink size={14} /></a>}
      <a className="spx-source-link" href={routeTo(venue)} target="_blank" rel="noopener noreferrer"><Compass size={15} /> Route</a>
      {venue.source !== venue.booking?.href && <a className="spx-source-link" href={venue.source} target="_blank" rel="noopener noreferrer">Betreiber <ExternalLink size={14} /></a>}
    </div>
    {roundsPath && venue.city === 'Berlin' && roundSports.map((item) => {
      const url = new URL(roundsPath, window.location.origin)
      url.searchParams.set('sport', item)
      url.searchParams.set('ort', venue.id)
      url.searchParams.set('quelle', 'sportstaetten')
      const label = roundSports.length === 1 ? 'Runde hier planen' : `${describeSport(item).label}-Runde hier planen`
      return <a key={item} className="spx-compact spx-venue-round" href={withRoundsReturn(url.href, sport)} onClick={onPlan}
        aria-label={`${label} · ${venue.name}`}>
        <Plus size={16} aria-hidden="true" /> {label}
      </a>
    })}
  </div>
}

export function VerifiedPlaces({ sport, city, onCityChange, initialFilter, roundsPath, restoredView }: {
  sport: Sport | null
  city: City
  onCityChange: (city: City) => void
  initialFilter: PlaceFilter
  roundsPath?: string
  restoredView?: PlacesView
}) {
  const filters: PlaceFilter[] = sport === 'tennis' ? ['all', 'club', 'Halle', 'Draußen']
    : sport === 'bjj' ? ['all', 'Gi', 'No-Gi', 'Open Mat', 'Probetraining'] : ['all']
  const startingFilter = restoredView?.filter ?? initialFilter
  const [query, setQuery] = useState(restoredView?.query ?? '')
  const [filter, setFilter] = useState<PlaceFilter>(filters.includes(startingFilter) ? startingFilter : 'all')
  const [selection, setSelection] = useState<{ id: string } | null>(restoredView ? { id: restoredView.venueId } : null)
  const mapSection = useRef<HTMLDivElement>(null)
  const selectVenue = useCallback((id: string) => setSelection({ id }), [])
  const applicable = useMemo(() => venues.filter((venue) => venue.city === city && (!sport || venue.sports.includes(sport))), [city, sport])
  const rememberVenue = (venueId: string) => {
    selectVenue(venueId)
    rememberPlacesView({ sport, city, query, filter, venueId })
  }

  const matches = useMemo(() => {
    const terms = query.trim().toLocaleLowerCase('de').split(/\s+/).filter(Boolean)
    return applicable.filter((venue) => {
      if (filter === 'club' && !venue.club) return false
      if (filter !== 'all' && filter !== 'club' && !venue.tags.includes(filter)) return false
      const text = `${venue.name} ${venue.address} ${venue.district} ${venue.tags.join(' ')}`.toLocaleLowerCase('de')
      return terms.every((term) => text.includes(term))
    })
  }, [applicable, filter, query])

  const active = matches.find((venue) => venue.id === selection?.id)
  const title = sport === 'tennis' ? 'Tennisplätze & Vereine' : sport === 'bjj' ? 'BJJ-Gyms' : sport ? getSportPresentation(sport).place : 'Sportstätten entdecken'

  return <>
    <div className="spx-section-heading"><h2>{title}</h2><CitySelect city={city} onChange={(value) => { onCityChange(value); setSelection(null) }} /></div>
    <label className="spx-venue-search">
      <Search size={18} />
      <input type="search" aria-label="Sportstätten suchen" placeholder="Name, Bezirk oder PLZ" value={query} onChange={(event) => { setQuery(event.target.value); setSelection(null) }} />
    </label>
    {filters.length > 1 && <div className="spx-filters spx-venue-filters" role="group" aria-label="Sportstätten filtern">
      {filters.map((option) => <button type="button" key={option} aria-pressed={filter === option} onClick={() => { setFilter(option); setSelection(null) }}>
        {option === 'all' ? 'Alle' : option === 'club' ? 'Vereine' : option}
      </button>)}
    </div>}
    <div className="spx-map-layout">
      <div ref={mapSection} className="spx-map-area">
        <Suspense fallback={<div className="spx-real-map spx-map-loading" role="status">Karte wird geladen …</div>}>
          <SportMap city={city} venues={matches} selected={active} selection={selection} onSelect={selectVenue} />
        </Suspense>
      </div>
      <div className="spx-venue-results">
        <span className="sr-only" role="status">{active && `${active.name} ausgewählt`}</span>
        {active && <div className="spx-active-venue">
          <div className="spx-active-venue-title"><MapPin size={18} /><h3>{active.name}</h3></div>
          <VenueDetails venue={active} sport={sport} roundsPath={roundsPath} onPlan={() => rememberVenue(active.id)} />
        </div>}
        <div className="spx-list-header spx-venue-header">
          <h3 aria-live="polite">{matches.length === 1 ? '1 geprüfter Ort' : `${matches.length} geprüfte Orte`}</h3>
          {applicable.length > 0 && <span>Geprüft am {sourceCheckDate}</span>}
        </div>
        {matches.length === 0 && <div className="spx-empty spx-venue-empty">
          <MapPin size={22} />
          <div>{applicable.length > 0 ? <>
            <p>Für deine Suche gibt es keine Treffer.</p>
            <button className="spx-compact" type="button" onClick={() => { setFilter('all'); setQuery(''); setSelection(null) }}>Filter zurücksetzen</button>
          </> : <>
            <p>Für diese Sportart sind in {city} noch keine geprüften Orte hinterlegt.</p>
            {city === 'Berlin' && <a className="spx-source-link" href={berlinFacilities} target="_blank" rel="noopener noreferrer">Berliner Sportstättenportal <ExternalLink size={14} /></a>}
          </>}</div>
        </div>}
        <div className="spx-place-list">{matches.map((venue) => <article className="spx-verified-venue" key={venue.id} data-focused={active?.id === venue.id}>
          <div className="spx-verified-venue-head">
            <div><p>{venue.district}{!sport && ` · ${venue.sports.map((item) => describeSport(item).label).join(' · ')}`}</p><h4>{venue.name}</h4></div>
            <button className="spx-compact" type="button" aria-pressed={active?.id === venue.id} aria-label={`${venue.name} auf der Karte zeigen`} onClick={() => {
              selectVenue(venue.id)
              mapSection.current?.scrollIntoView({ block: 'start' })
            }}><MapPin size={15} /> Karte</button>
          </div>
          <VenueDetails venue={venue} sport={sport} roundsPath={roundsPath} onPlan={() => rememberVenue(venue.id)} />
        </article>)}</div>
        {applicable.length > 0 && <p className="spx-source-note">
          Zeiten, Preise und freie Termine findest du beim Anbieter. <a href={berlinAddressSource} target="_blank" rel="noopener noreferrer">Amtliche Berliner Adressdaten</a>
        </p>}
      </div>
    </div>
  </>
}
