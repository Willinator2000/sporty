import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Compass, ExternalLink, Globe2, List, Map as MapIcon, MapPin, Plus, Search, X } from 'lucide-react'
import { withRoundsReturn } from '../pilot/src/data'
import { berlinAddressSource, berlinFacilities, cities, sourceCheckDate, venues, type City, type Venue, type VenueTag } from './discoveryData'
import { accessBadgeLabel, rememberPlacesView, type PlaceAccessFilter, type PlaceFilter, type PlacesView, type PlacesViewMode } from './placesReturn'
import { coreRoundSports, describeSport, isCoreRoundSport, type Sport } from './sports'
import { SportIcon, hasCustomSportIcon } from './SportIcon'
import { getSportPresentation } from './sportPersonalization'
import './verifiedDiscovery.css'

const SportMap = lazy(() => import('./SportMap'))

const accessFilters: readonly { id: PlaceAccessFilter; label: string }[] = [
  { id: 'all', label: 'Alle' },
  { id: 'free', label: 'Kostenlos' },
  { id: 'club', label: 'Verein' },
  { id: 'bookable', label: 'Buchbar' },
]

const focusSportLabels: Record<string, string> = {
  tennis: 'Tennis',
  bjj: 'BJJ',
  fussball: 'Fußball',
  laufen: 'Laufen',
  basketball: 'Basketball',
}

function isAccessFilter(value: PlaceFilter | undefined): value is PlaceAccessFilter {
  return value === 'all' || value === 'free' || value === 'club' || value === 'bookable'
}

function isVenueTag(value: PlaceFilter | undefined): value is VenueTag {
  return Boolean(value && !isAccessFilter(value))
}

export function CitySelect({ city, onChange }: { city: City; onChange: (city: City) => void }) {
  return (
    <label className="spx-city">
      <Globe2 size={15} aria-hidden="true" />
      <select aria-label="Stadt" value={city} onChange={(event) => onChange(event.target.value as City)}>
        {cities.map((name) => <option key={name}>{name}</option>)}
      </select>
    </label>
  )
}

function routeTo({ position: [latitude, longitude] }: Venue) {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`
}

export function VerifiedPlaces({ sport, city, onCityChange, initialFilter, roundsPath, restoredView }: {
  sport: Sport | null
  city: City
  onCityChange: (city: City) => void
  initialFilter: PlaceFilter
  roundsPath?: string
  restoredView?: PlacesView
}) {
  const listTabId = useId()
  const mapTabId = useId()
  const listTabRef = useRef<HTMLButtonElement>(null)
  const mapTabRef = useRef<HTMLButtonElement>(null)
  const mapSection = useRef<HTMLDivElement>(null)
  const previousSportProp = useRef(sport)

  const [localSport, setLocalSport] = useState<Sport | null>(() => restoredView ? restoredView.sport : sport)
  const [query, setQuery] = useState(restoredView?.query ?? '')
  const [filter, setFilter] = useState<PlaceAccessFilter>(() => {
    if (restoredView) return isAccessFilter(restoredView.filter) ? restoredView.filter : 'all'
    return isAccessFilter(initialFilter) ? initialFilter : 'all'
  })
  const [tagFilter, setTagFilter] = useState<VenueTag | null>(() => {
    if (restoredView) return isVenueTag(restoredView.filter) ? restoredView.filter : null
    return isVenueTag(initialFilter) ? initialFilter : null
  })
  const [viewMode, setViewMode] = useState<PlacesViewMode>(() => restoredView?.viewMode ?? 'list')
  const [selection, setSelection] = useState<{ id: string } | null>(() => restoredView?.venueId ? { id: restoredView.venueId } : null)
  const [remoteVenues, setRemoteVenues] = useState<Venue[] | null>(null)
  const [remoteTotal, setRemoteTotal] = useState<number | null>(null)
  const [remoteCityTotal, setRemoteCityTotal] = useState<number | null>(null)
  const [remoteLoading, setRemoteLoading] = useState(false)
  const [listLimit, setListLimit] = useState(40)

  useEffect(() => {
    setListLimit(40)
  }, [city, localSport, filter, tagFilter, query])

  useEffect(() => {
    if (city !== 'Berlin') {
      setRemoteVenues(null)
      setRemoteTotal(null)
      setRemoteCityTotal(null)
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setRemoteLoading(true)
      try {
        const params = new URLSearchParams({ city })
        if (localSport && isCoreRoundSport(localSport)) params.set('sport', localSport)
        if (filter !== 'all') params.set('access', filter)
        if (tagFilter) params.set('tag', tagFilter)
        if (query.trim()) params.set('q', query.trim())
        params.set('limit', viewMode === 'map' ? '1800' : String(listLimit))
        const res = await fetch('/api/venues?' + params.toString(), {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        })
        if (!res.ok) throw new Error('HTTP ' + res.status)
        const data = (await res.json()) as { venues?: Venue[]; total?: number; cityTotal?: number }
        if (Array.isArray(data.venues)) {
          setRemoteVenues(data.venues)
          setRemoteTotal(typeof data.total === 'number' ? data.total : data.venues.length)
          setRemoteCityTotal(typeof data.cityTotal === 'number' ? data.cityTotal : data.venues.length)
        }
      } catch {
        if (!controller.signal.aborted) {
          setRemoteVenues(null)
          setRemoteTotal(null)
          setRemoteCityTotal(null)
        }
      } finally {
        if (!controller.signal.aborted) setRemoteLoading(false)
      }
    }, query.trim() ? 160 : 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [city, localSport, filter, tagFilter, query, viewMode, listLimit])

  useEffect(() => {
    if (previousSportProp.current === sport) return
    previousSportProp.current = sport
    setLocalSport(sport)
    setSelection(null)
  }, [sport])

  const selectVenue = useCallback((id: string) => setSelection({ id }), [])
  const clearSelection = useCallback(() => setSelection(null), [])

  const sportOptions = useMemo(() => {
    const base: { id: Sport | null; label: string }[] = [
      { id: null, label: 'Alle' },
      ...coreRoundSports.map((id) => ({ id, label: focusSportLabels[id] ?? describeSport(id).label })),
    ]
    const extra = [sport, localSport].find((item) => Boolean(item && !isCoreRoundSport(item) && venues.some((venue) => venue.sports.includes(item))))
    if (extra) base.push({ id: extra, label: describeSport(extra).label })
    return base
  }, [sport, localSport])

  const applicable = useMemo(
    () => venues.filter((venue) => venue.city === city && (!localSport || venue.sports.includes(localSport))),
    [city, localSport],
  )

  const localMatches = useMemo(() => {
    const terms = query.trim().toLocaleLowerCase('de').split(/\s+/).filter(Boolean)
    return applicable.filter((venue) => {
      if (filter !== 'all' && venue.access !== filter) return false
      if (tagFilter && !venue.tags.includes(tagFilter)) return false
      if (terms.length === 0) return true
      const text = `${venue.name} ${venue.address} ${venue.district} ${venue.description} ${venue.tags.join(' ')}`.toLocaleLowerCase('de')
      return terms.every((term) => text.includes(term))
    })
  }, [applicable, filter, tagFilter, query])

  const usingFullCatalog = remoteVenues !== null && (!localSport || isCoreRoundSport(localSport))
  const matches = usingFullCatalog ? remoteVenues : localMatches
  const totalCount = usingFullCatalog ? (remoteTotal ?? matches.length) : localMatches.length
  const totalAvailable = usingFullCatalog ? (remoteCityTotal ?? totalCount) : applicable.length
  const hasMoreList = usingFullCatalog && viewMode === 'list' && matches.length < totalCount

  const active = useMemo(() => matches.find((venue) => venue.id === selection?.id), [matches, selection])

  const rememberVenue = useCallback((venueId: string, overrideMode?: PlacesViewMode) => {
    setSelection({ id: venueId })
    rememberPlacesView({
      sport: localSport,
      city,
      query,
      filter: tagFilter ?? filter,
      viewMode: overrideMode ?? viewMode,
      venueId,
    })
  }, [localSport, city, query, tagFilter, filter, viewMode])

  const resetFilters = () => {
    setFilter('all')
    setTagFilter(null)
    setQuery('')
    setSelection(null)
  }

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const nextMode: PlacesViewMode = event.key === 'Home' ? 'list'
      : event.key === 'End' ? 'map'
      : viewMode === 'list' ? 'map' : 'list'
    setViewMode(nextMode)
    const targetRef = nextMode === 'list' ? listTabRef : mapTabRef
    targetRef.current?.focus()
  }

  const title = localSport === 'tennis' ? 'Tennisplätze & Vereine'
    : localSport === 'bjj' ? 'BJJ-Gyms'
    : localSport ? getSportPresentation(localSport).place
    : 'Sportstätten entdecken'

  const hasActiveFilters = filter !== 'all' || tagFilter !== null || query.trim().length > 0

  return (
    <div className="spx-places">
      <div className="spx-section-heading">
        <h2>{title}</h2>
        <CitySelect city={city} onChange={(value) => { onCityChange(value); setSelection(null) }} />
      </div>

      <div className="spx-places-controls">
        <label className="spx-venue-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            aria-label="Sportstätten suchen"
            placeholder="Name, Bezirk oder Adresse"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setSelection(null) }}
          />
        </label>

        <div className="spx-sport-pills" role="group" aria-label="Sportart filtern">
          {sportOptions.map((option) => (
            <button
              type="button"
              key={option.id ?? 'all'}
              aria-pressed={localSport === option.id}
              onClick={() => { setLocalSport(option.id); setSelection(null) }}
            >
              {option.id && hasCustomSportIcon(option.id) && <SportIcon sport={option.id} size={17} />}
              <span>{option.label}</span>
            </button>
          ))}
        </div>

        <div className="spx-filters spx-venue-filters" role="group" aria-label="Zugang filtern">
          {accessFilters.map((option) => (
            <button
              type="button"
              key={option.id}
              aria-pressed={filter === option.id}
              onClick={() => { setFilter(option.id); setSelection(null) }}
            >
              {option.label}
            </button>
          ))}
          {tagFilter && (
            <button
              type="button"
              className="spx-tag-filter-chip"
              aria-pressed="true"
              aria-label={`Filter ${tagFilter} entfernen`}
              onClick={() => { setTagFilter(null); setSelection(null) }}
            >
              {tagFilter} <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="spx-view-bar">
          <div className="spx-view-toggle" role="tablist" aria-label="Ansicht wählen">
            <button
              ref={listTabRef}
              id={listTabId}
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              tabIndex={viewMode === 'list' ? 0 : -1}
              onKeyDown={handleTabKeyDown}
              onClick={() => setViewMode('list')}
            >
              <List size={16} aria-hidden="true" />
              <span>Liste</span>
            </button>
            <button
              ref={mapTabRef}
              id={mapTabId}
              type="button"
              role="tab"
              aria-selected={viewMode === 'map'}
              tabIndex={viewMode === 'map' ? 0 : -1}
              onKeyDown={handleTabKeyDown}
              onClick={() => setViewMode('map')}
            >
              <MapIcon size={16} aria-hidden="true" />
              <span>Karte</span>
            </button>
          </div>
          <div className="spx-places-count" aria-live="polite">
            <strong>
              {remoteLoading && matches.length === 0
                ? 'Orte werden geladen …'
                : totalCount === 1
                  ? '1 Ort'
                  : `${totalCount.toLocaleString('de-DE')} Orte`}
            </strong>
            {totalAvailable > 0 && (
              <span>{usingFullCatalog ? 'OpenStreetMap + Sporty geprüft' : `Geprüft am ${sourceCheckDate}`}</span>
            )}
          </div>
        </div>
      </div>

      {viewMode === 'map' ? (
        <div
          ref={mapSection}
          className="spx-map-area"
          role="tabpanel"
          aria-labelledby={mapTabId}
        >
          <span className="sr-only" role="status">{active ? `${active.name} ausgewählt` : ''}</span>
          {matches.length === 0 && (
            <div className="spx-empty spx-venue-empty spx-map-empty-banner">
              <MapPin size={20} aria-hidden="true" />
              <div>
                {applicable.length > 0 ? (
                  <>
                    <p>Für deine Filter gibt es aktuell keine Orte auf der Karte.</p>
                    <button className="spx-compact" type="button" onClick={resetFilters}>Filter zurücksetzen</button>
                  </>
                ) : (
                  <>
                    <p>Für diese Sportart sind in {city} noch keine geprüften Orte hinterlegt.</p>
                    {localSport && (
                      <button className="spx-compact" type="button" onClick={() => { setLocalSport(null); setSelection(null) }}>
                        Alle Sportarten zeigen
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          <Suspense fallback={<div className="spx-real-map spx-map-loading" role="status">Karte wird geladen …</div>}>
            <SportMap
              city={city}
              venues={matches}
              selected={active}
              selection={selection}
              activeSport={localSport}
              roundsPath={roundsPath}
              returnSport={localSport ?? sport}
              onSelect={selectVenue}
              onCloseDetails={clearSelection}
              onPlanRound={(venueId) => rememberVenue(venueId, 'map')}
            />
          </Suspense>
        </div>
      ) : (
        <div
          className="spx-venue-results"
          role="tabpanel"
          aria-labelledby={listTabId}
        >
          {matches.length === 0 && (
            <div className="spx-empty spx-venue-empty">
              <MapPin size={22} aria-hidden="true" />
              <div>
                {applicable.length > 0 ? (
                  <>
                    <p>Für deine Suche gibt es keine Treffer.</p>
                    {hasActiveFilters && (
                      <button className="spx-compact" type="button" onClick={resetFilters}>Filter zurücksetzen</button>
                    )}
                  </>
                ) : (
                  <>
                    <p>Für diese Sportart sind in {city} noch keine geprüften Orte hinterlegt.</p>
                    {localSport && (
                      <button className="spx-compact" type="button" onClick={() => { setLocalSport(null); setSelection(null) }}>
                        Alle Sportarten zeigen
                      </button>
                    )}
                    {city === 'Berlin' && (
                      <a className="spx-source-link" href={berlinFacilities} target="_blank" rel="noopener noreferrer">
                        Berliner Sportstättenportal <ExternalLink size={14} aria-hidden="true" />
                      </a>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          <div className="spx-place-list">
            {matches.map((venue) => {
              const roundSports = venue.sports
                .filter(isCoreRoundSport)
                .filter((item) => !localSport || localSport === item)
              const websiteHref = venue.booking?.href ?? venue.source
              return (
                <article
                  className="spx-verified-venue"
                  key={venue.id}
                  data-focused={active?.id === venue.id}
                >
                  <div className="spx-verified-venue-head">
                    <div className="spx-verified-venue-title">
                      <div className="spx-verified-venue-meta">
                        <span className="spx-access-badge" data-access={venue.access}>
                          {accessBadgeLabel(venue.access)}
                        </span>
                        {venue.courtCount && venue.courtCount > 1 && (
                          <span className="spx-court-count-pill">{venue.courtCount} Plätze</span>
                        )}
                        <span className="spx-venue-district">
                          {venue.district} · {venue.sports.map((item) => describeSport(item).label).join(' · ')}
                        </span>
                      </div>
                      <h4>{venue.name}</h4>
                    </div>
                  </div>
                  <div className="spx-venue-details">
                    <address>{venue.address}</address>
                    <p>{venue.description}</p>
                    {venue.tags.length > 0 && (
                      <div className="spx-venue-tags">
                        {venue.tags.map((tag) => <span key={tag}>{tag}</span>)}
                      </div>
                    )}
                    <div className="spx-venue-card-actions">
                      {roundsPath && venue.city === 'Berlin' && roundSports.map((item) => {
                        const url = new URL(roundsPath, window.location.origin)
                        url.searchParams.set('sport', item)
                        url.searchParams.set('ort', venue.id)
                        url.searchParams.set('quelle', 'sportstaetten')
                        const label = roundSports.length === 1 ? 'Runde hier planen' : `${describeSport(item).label}-Runde hier planen`
                        return (
                          <a
                            key={item}
                            className="spx-primary spx-venue-round"
                            href={withRoundsReturn(url.href, localSport ?? sport)}
                            onClick={() => rememberVenue(venue.id, 'list')}
                            aria-label={`${label} · ${venue.name}`}
                          >
                            <Plus size={16} aria-hidden="true" /> {label}
                          </a>
                        )
                      })}
                      <div className="spx-venue-actions">
                        <button
                          className="spx-compact"
                          type="button"
                          aria-label={`${venue.name} auf der Karte zeigen`}
                          onClick={() => {
                            selectVenue(venue.id)
                            setViewMode('map')
                            window.requestAnimationFrame(() => mapSection.current?.scrollIntoView({ block: 'start' }))
                          }}
                        >
                          <MapPin size={15} aria-hidden="true" /> Auf Karte
                        </button>
                        <a className="spx-source-link" href={routeTo(venue)} target="_blank" rel="noopener noreferrer">
                          <Compass size={15} aria-hidden="true" /> Route
                        </a>
                        <a className="spx-source-link" href={websiteHref} target="_blank" rel="noopener noreferrer">
                          Website / Buchen <ExternalLink size={14} aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>

          {hasMoreList && (
            <button
              type="button"
              className="spx-compact spx-load-more"
              disabled={remoteLoading}
              onClick={() => setListLimit((current) => current + 60)}
            >
              {remoteLoading
                ? 'Weitere Orte werden geladen …'
                : `Mehr Orte laden (${matches.length} von ${totalCount.toLocaleString('de-DE')})`}
            </button>
          )}

          {totalAvailable > 0 && (
            <p className="spx-source-note">
              Datenbasis: OpenStreetMap (ODbL) &amp; Sporty-Verzeichnis. Zeiten und freie Termine beim Anbieter.{' '}
              <a href={berlinAddressSource} target="_blank" rel="noopener noreferrer">Amtliche Berliner Adressdaten</a>
            </p>
          )}
        </div>
      )}
    </div>
  )
}
