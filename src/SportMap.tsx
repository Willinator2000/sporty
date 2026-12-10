import { useCallback, useEffect, useRef, useState } from 'react'
import { circleMarker, divIcon, featureGroup, latLngBounds, map as createMap, marker, tileLayer } from 'leaflet'
import type { CircleMarker, Map as LeafletMap, Marker, TileLayer } from 'leaflet'
import { Compass, Crosshair, ExternalLink, LocateFixed, Minus, Plus, X } from 'lucide-react'
import { withRoundsReturn } from '../pilot/src/data'
import { cityCenters, type City, type Venue } from './discoveryData'
import { accessBadgeLabel } from './placesReturn'
import { describeSport, isCoreRoundSport, type Sport } from './sports'
import 'leaflet/dist/leaflet.css'

const LIGHT_TILE_URL = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'
const DARK_TILE_URL = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'

function isDarkTheme() {
  return document.documentElement.dataset.theme === 'dark'
}

function sportPinSvg(sport: string): string {
  const attrs = 'width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"'
  switch (sport) {
    case 'tennis':
      return `<svg ${attrs}><circle cx="12" cy="12" r="9.25"/><path d="M5.6 5.6c2.6 2.1 4.1 4.4 4.1 6.4s-1.5 4.3-4.1 6.4"/><path d="M18.4 5.6c-2.6 2.1-4.1 4.4-4.1 6.4s1.5 4.3 4.1 6.4"/></svg>`
    case 'bjj':
      return `<svg ${attrs}><path d="M3 10.2h18M3 13.8h6.2m5.6 0H21"/><rect x="8.8" y="8.8" width="6.4" height="5.6" rx="1.6"/><path d="M10.4 14.4 6.8 20.5H10l2-3.4 2 3.4h3.2l-3.6-6.1"/></svg>`
    case 'fussball':
      return `<svg ${attrs}><circle cx="12" cy="12" r="9.25"/><polygon points="12,7.6 15.8,10.4 14.3,14.8 9.7,14.8 8.2,10.4"/><path d="M12 7.6V2.9M15.8 10.4l4.5-1.5M14.3 14.8l2.8 4M9.7 14.8l-2.8 4M8.2 10.4 3.7 8.9"/></svg>`
    case 'laufen':
      return `<svg ${attrs}><path d="M3.5 16.5h15.2c1.4 0 2.3-.9 2.3-2.1 0-1-.7-1.9-1.8-2.1l-4.2-.8-2.7-4.3c-.3-.5-1-.6-1.5-.2l-1.5 1.3c-1.1 1-2.7 1.2-4 .5L3.8 8c-.6 1.5-.8 3.6-.3 6.2v2.3Z"/><path d="M3.5 19.2h16.8M9.6 12.2l2.1-.9M11.6 14.2l2.1-.8"/></svg>`
    case 'basketball':
      return `<svg ${attrs}><circle cx="12" cy="12" r="9.25"/><path d="M2.8 12h18.4M12 2.8v18.4"/><path d="M5.6 5.6c2.2 2 3.4 4.1 3.4 6.4s-1.2 4.4-3.4 6.4M18.4 5.6c-2.2 2-3.4 4.1-3.4 6.4s1.2 4.4 3.4 6.4"/></svg>`
    default:
      return `<svg ${attrs}><circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M7 12h10"/></svg>`
  }
}

function resolvePinSport(venue: Venue, activeSport: Sport | null): string {
  if (activeSport && venue.sports.includes(activeSport)) return activeSport
  return venue.sports.find(isCoreRoundSport) ?? venue.sports[0] ?? 'tennis'
}

function createPinIcon(pinSport: string, isSelected: boolean) {
  return divIcon({
    className: 'spx-sport-pin',
    html: `<span class="spx-sport-pin-badge" data-sport="${pinSport}" data-selected="${String(isSelected)}">${sportPinSvg(pinSport)}</span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  })
}

function framePlaces(map: LeafletMap, city: City, venues: readonly Venue[]) {
  if (venues.length === 0) {
    map.setView(cityCenters[city], 12, { animate: false })
  } else {
    map.fitBounds(latLngBounds(venues.map(({ position }) => position)), { padding: [32, 32], maxZoom: 14, animate: false })
  }
}

function routeTo({ position: [latitude, longitude] }: Venue) {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`
}

export default function SportMap({
  city,
  venues,
  selected,
  selection,
  activeSport,
  roundsPath,
  returnSport,
  onSelect,
  onCloseDetails,
  onPlanRound,
}: {
  city: City
  venues: readonly Venue[]
  selected: Venue | undefined
  selection: { id: string } | null
  activeSport: Sport | null
  roundsPath?: string
  returnSport: Sport | null
  onSelect: (id: string) => void
  onCloseDetails: () => void
  onPlanRound: (venueId: string) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<LeafletMap | null>(null)
  const tileLayerRef = useRef<TileLayer | null>(null)
  const currentTileUrl = useRef<string>(isDarkTheme() ? DARK_TILE_URL : LIGHT_TILE_URL)
  const markers = useRef(new Map<string, { pin: Marker; pinSport: string }>())
  const userLocation = useRef<CircleMarker | null>(null)
  const [tilesUnavailable, setTilesUnavailable] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locationMessage, setLocationMessage] = useState('')

  useEffect(() => {
    const element = container.current
    if (!element) return
    const instance = createMap(element, {
      zoomControl: false,
      scrollWheelZoom: false,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    })
    map.current = instance
    instance.attributionControl.setPrefix(false)

    const initialUrl = isDarkTheme() ? DARK_TILE_URL : LIGHT_TILE_URL
    currentTileUrl.current = initialUrl
    const tiles = tileLayer(initialUrl, {
      maxZoom: 20,
      subdomains: 'abcd',
      attribution: TILE_ATTRIBUTION,
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(instance)
    tileLayerRef.current = tiles

    let loaded = false
    tiles.on('tileload', () => { loaded = true; setTilesUnavailable(false) })
    tiles.on('tileerror', () => { if (!loaded) setTilesUnavailable(true) })
    tiles.on('loading', () => { loaded = false })

    const themeObserver = new MutationObserver(() => {
      const nextUrl = isDarkTheme() ? DARK_TILE_URL : LIGHT_TILE_URL
      if (currentTileUrl.current === nextUrl) return
      currentTileUrl.current = nextUrl
      loaded = false
      tiles.setUrl(nextUrl)
    })
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

    instance.on('locationfound', ({ latlng }) => {
      userLocation.current?.remove()
      userLocation.current = circleMarker(latlng, { radius: 7, color: '#ffffff', fillColor: '#2364d2', fillOpacity: 1 })
        .bindTooltip('Mein Standort').addTo(instance)
      instance.setView(latlng, 14, { animate: false })
      setLocating(false)
    })
    instance.on('locationerror', () => {
      setLocating(false)
      setLocationMessage('Standort derzeit nicht verfügbar. Du kannst die Karte weiter manuell verwenden.')
    })

    const resizeObserver = new ResizeObserver(() => instance.invalidateSize({ pan: false }))
    resizeObserver.observe(element)

    return () => {
      themeObserver.disconnect()
      resizeObserver.disconnect()
      instance.stopLocate()
      instance.stop()
      instance.remove()
      map.current = null
      tileLayerRef.current = null
      userLocation.current = null
    }
  }, [])

  useEffect(() => {
    const instance = map.current
    if (!instance) return
    framePlaces(instance, city, venues)
    const group = featureGroup().addTo(instance)
    for (const venue of venues) {
      const pinSport = resolvePinSport(venue, activeSport)
      const isSelected = venue.id === selection?.id
      const pin = marker(venue.position, {
        icon: createPinIcon(pinSport, isSelected),
        title: venue.name,
        alt: venue.name,
        keyboard: true,
      })
      pin.on('click', () => onSelect(venue.id)).addTo(group)
      const element = pin.getElement()
      if (element) {
        element.setAttribute('data-sport', pinSport)
        element.setAttribute('data-selected', String(isSelected))
        element.setAttribute('role', 'button')
        element.setAttribute('tabindex', '0')
        element.setAttribute('aria-label', `${venue.name}, ${venue.district}`)
        element.setAttribute('aria-pressed', String(isSelected))
        element.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          event.stopPropagation()
          onSelect(venue.id)
        })
      }
      markers.current.set(venue.id, { pin, pinSport })
    }
    return () => {
      group.remove()
      markers.current.clear()
    }
    // Selection styling and pan/zoom are updated in the dedicated selection effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, venues, activeSport, onSelect])

  useEffect(() => {
    for (const [id, { pin }] of markers.current) {
      const active = id === selected?.id
      const element = pin.getElement()
      if (element) {
        element.setAttribute('data-selected', String(active))
        element.setAttribute('aria-pressed', String(active))
        const badge = element.querySelector('.spx-sport-pin-badge')
        badge?.setAttribute('data-selected', String(active))
      }
      pin.setZIndexOffset(active ? 1000 : 0)
    }
    if (selected && map.current) {
      map.current.setView(selected.position, Math.max(map.current.getZoom(), 14), {
        animate: false,
      })
    }
  }, [selected, selection, venues])

  const recenter = useCallback(() => {
    if (!map.current) return
    framePlaces(map.current, city, venues)
  }, [city, venues])

  const roundSports = selected
    ? selected.sports.filter(isCoreRoundSport).filter((item) => !activeSport || activeSport === item)
    : []
  const websiteHref = selected?.booking?.href ?? selected?.source

  return (
    <div className="spx-real-map-panel">
      <div className="spx-real-map-wrap">
        <div ref={container} className="spx-real-map" role="region" aria-label={`Sportstättenkarte ${city}`} />
        <div className="spx-map-zoom" role="group" aria-label="Karten-Zoom">
          <button
            type="button"
            className="spx-map-control-btn"
            aria-label="Vergrößern"
            title="Vergrößern"
            onClick={() => map.current?.zoomIn(undefined, { animate: false })}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="spx-map-control-btn"
            aria-label="Verkleinern"
            title="Verkleinern"
            onClick={() => map.current?.zoomOut(undefined, { animate: false })}
          >
            <Minus size={18} aria-hidden="true" />
          </button>
        </div>
        {selected && (
          <section className="spx-map-detail-card" aria-label={`Details zu ${selected.name}`}>
            <div className="spx-map-detail-head">
              <div className="spx-map-detail-meta">
                <span className="spx-access-badge" data-access={selected.access}>
                  {accessBadgeLabel(selected.access)}
                </span>
                <span className="spx-map-detail-district">{selected.district}</span>
              </div>
              <button
                type="button"
                className="spx-map-detail-close"
                aria-label="Details schließen"
                onClick={onCloseDetails}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <h3>{selected.name}</h3>
            <address className="spx-map-detail-address">{selected.address}</address>
            <div className="spx-map-detail-actions">
              {roundsPath && selected.city === 'Berlin' && roundSports.map((item) => {
                const url = new URL(roundsPath, window.location.origin)
                url.searchParams.set('sport', item)
                url.searchParams.set('ort', selected.id)
                url.searchParams.set('quelle', 'sportstaetten')
                const label = roundSports.length === 1 ? 'Runde hier planen' : `${describeSport(item).label}-Runde hier planen`
                return (
                  <a
                    key={item}
                    className="spx-primary spx-map-detail-cta"
                    href={withRoundsReturn(url.href, returnSport)}
                    onClick={() => onPlanRound(selected.id)}
                  >
                    <Plus size={16} aria-hidden="true" /> {label}
                  </a>
                )
              })}
              {websiteHref && (
                <a className="spx-compact" href={websiteHref} target="_blank" rel="noopener noreferrer">
                  Website / Buchen <ExternalLink size={14} aria-hidden="true" />
                </a>
              )}
              <a className="spx-compact" href={routeTo(selected)} target="_blank" rel="noopener noreferrer">
                <Compass size={15} aria-hidden="true" /> Route
              </a>
            </div>
          </section>
        )}
      </div>
      <div className="spx-map-actions">
        <button type="button" className="spx-compact spx-map-action-btn" onClick={recenter}>
          <LocateFixed size={15} aria-hidden="true" /> Zentrieren
        </button>
        <button
          type="button"
          className="spx-compact spx-map-action-btn"
          disabled={locating}
          onClick={() => {
            setLocationMessage('')
            setLocating(true)
            map.current?.locate({ timeout: 8000, maximumAge: 120000 })
          }}
        >
          <Crosshair size={15} aria-hidden="true" /> {locating ? 'Suche …' : 'Mein Standort'}
        </button>
      </div>
      {tilesUnavailable && (
        <p className="spx-source-note" role="status">
          Die Hintergrundkarte ist gerade nicht erreichbar. Adressen und Routen findest du in der Liste.
        </p>
      )}
      {locationMessage && <p className="spx-source-note" role="status">{locationMessage}</p>}
    </div>
  )
}
