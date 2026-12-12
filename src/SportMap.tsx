import { useCallback, useEffect, useRef, useState } from 'react'
import { circleMarker, divIcon, featureGroup, latLngBounds, map as createMap, marker, point, tileLayer } from 'leaflet'
import type { CircleMarker, FeatureGroup, Map as LeafletMap, Marker } from 'leaflet'
import { Compass, Crosshair, ExternalLink, LocateFixed, Minus, Plus, X } from 'lucide-react'
import { withRoundsReturn } from '../pilot/src/data'
import { cityCenters, type City, type Venue } from './discoveryData'
import { CLUSTER_DISAGGREGATE_ZOOM, clusterCellSizeForZoom, computeSafePanOffset } from './mapClustering'
import { accessBadgeLabel } from './placesReturn'
import { describeSport, isCoreRoundSport, type Sport } from './sports'
import 'leaflet/dist/leaflet.css'

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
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

function createClusterIcon(count: number, sport: string | null) {
  const tier = count >= 50 ? 'lg' : count >= 12 ? 'md' : 'sm'
  const size = tier === 'lg' ? 46 : tier === 'md' ? 40 : 34
  const sportAttr = sport ? ` data-sport="${sport}"` : ''
  return divIcon({
    className: 'spx-sport-cluster',
    html: `<span class="spx-sport-cluster-badge" data-tier="${tier}"${sportAttr}>${count}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

function framePlaces(map: LeafletMap, city: City, venues: readonly Venue[], animate = false) {
  if (venues.length === 0) {
    map.setView(cityCenters[city], 12, { animate })
  } else if (venues.length > 60) {
    map.setView(cityCenters[city], 11, { animate })
  } else {
    map.fitBounds(latLngBounds(venues.map(({ position }) => position)), { padding: [36, 36], maxZoom: 14, animate })
  }
}

function routeTo({ position: [latitude, longitude] }: Venue) {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`
}

type ClusterBucket = {
  venues: Venue[]
  latSum: number
  lonSum: number
}

function clusterVenuesForZoom(
  map: LeafletMap,
  venues: readonly Venue[],
  selectedId: string | undefined,
): { singles: Venue[]; clusters: ClusterBucket[] } {
  const zoom = map.getZoom()
  const clusterZoom = Math.floor(zoom)
  const cellSize = clusterCellSizeForZoom(clusterZoom)
  const bounds = map.getBounds().pad(0.28)
  const visible = venues.filter((v) => v.id === selectedId || bounds.contains(v.position))

  if (cellSize === null || visible.length <= 24) {
    return { singles: visible, clusters: [] }
  }

  // Project in global world coordinates for `clusterZoom` so panning never shifts cluster boundaries.
  const grid = new Map<string, ClusterBucket>()
  const singles: Venue[] = []

  for (const venue of visible) {
    if (venue.id === selectedId) {
      singles.push(venue)
      continue
    }
    const worldPt = map.project(venue.position, clusterZoom)
    const gx = Math.floor(worldPt.x / cellSize)
    const gy = Math.floor(worldPt.y / cellSize)
    const key = `${gx}:${gy}`
    let bucket = grid.get(key)
    if (!bucket) {
      bucket = { venues: [], latSum: 0, lonSum: 0 }
      grid.set(key, bucket)
    }
    bucket.venues.push(venue)
    bucket.latSum += venue.position[0]
    bucket.lonSum += venue.position[1]
  }

  const clusters: ClusterBucket[] = []
  for (const bucket of grid.values()) {
    if (bucket.venues.length === 1) singles.push(bucket.venues[0])
    else clusters.push(bucket)
  }
  return { singles, clusters }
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
  const layerGroup = useRef<FeatureGroup | null>(null)
  const markers = useRef(new Map<string, { pin: Marker; pinSport: string }>())
  const userLocation = useRef<CircleMarker | null>(null)
  const venuesRef = useRef<readonly Venue[]>(venues)
  const selectedRef = useRef<Venue | undefined>(selected)
  const activeSportRef = useRef<Sport | null>(activeSport)
  const onSelectRef = useRef(onSelect)
  const onCloseRef = useRef(onCloseDetails)
  const lastFramedKey = useRef<string>('')
  const mapClickedVenueId = useRef<string | null>(null)
  const [tilesUnavailable, setTilesUnavailable] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locationMessage, setLocationMessage] = useState('')

  venuesRef.current = venues
  selectedRef.current = selected
  activeSportRef.current = activeSport
  onSelectRef.current = onSelect
  onCloseRef.current = onCloseDetails

  const syncSelectionStyles = useCallback((selectedId: string | undefined) => {
    for (const [id, { pin }] of markers.current) {
      const isSelected = id === selectedId
      const element = pin.getElement()
      if (element) {
        element.setAttribute('data-selected', String(isSelected))
        element.setAttribute('aria-pressed', String(isSelected))
        const badge = element.querySelector('.spx-sport-pin-badge')
        badge?.setAttribute('data-selected', String(isSelected))
      }
      pin.setZIndexOffset(isSelected ? 1000 : 0)
    }
  }, [])

  const renderMarkers = useCallback(() => {
    const instance = map.current
    if (!instance) return
    layerGroup.current?.remove()
    markers.current.clear()

    const group = featureGroup().addTo(instance)
    layerGroup.current = group
    const animate = !prefersReducedMotion()

    const { singles, clusters } = clusterVenuesForZoom(instance, venuesRef.current, selectedRef.current?.id)

    for (const cluster of clusters) {
      const center: [number, number] = [
        cluster.latSum / cluster.venues.length,
        cluster.lonSum / cluster.venues.length,
      ]
      const dominantSport = activeSportRef.current
        ?? (cluster.venues.every((v) => v.sports[0] === cluster.venues[0].sports[0]) ? cluster.venues[0].sports[0] : null)
      const pin = marker(center, {
        icon: createClusterIcon(cluster.venues.length, dominantSport),
        title: `${cluster.venues.length} Sportstätten in diesem Bereich`,
        alt: `${cluster.venues.length} Sportstätten`,
        keyboard: true,
      })
      const zoomIntoCluster = () => {
        const clusterBounds = latLngBounds(cluster.venues.map((v) => v.position))
        const nextZoom = Math.min(Math.floor(instance.getZoom()) + 2, CLUSTER_DISAGGREGATE_ZOOM)
        if (clusterBounds.getNorthEast().equals(clusterBounds.getSouthWest())) {
          instance.setView(center, nextZoom, { animate, duration: 0.35 })
        } else {
          instance.fitBounds(clusterBounds, {
            padding: [52, 52],
            maxZoom: CLUSTER_DISAGGREGATE_ZOOM,
            animate,
            duration: 0.38,
          })
        }
      }
      pin.on('click', (event) => {
        event.originalEvent?.stopPropagation()
        zoomIntoCluster()
      }).addTo(group)
      const element = pin.getElement()
      if (element) {
        element.setAttribute('role', 'button')
        element.setAttribute('tabindex', '0')
        element.setAttribute('aria-label', `${cluster.venues.length} Sportstätten vergrößern`)
        element.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          event.stopPropagation()
          zoomIntoCluster()
        })
      }
    }

    for (const venue of singles) {
      const pinSport = resolvePinSport(venue, activeSportRef.current)
      const isSelected = venue.id === selectedRef.current?.id
      const pin = marker(venue.position, {
        icon: createPinIcon(pinSport, isSelected),
        title: venue.name,
        alt: venue.name,
        keyboard: true,
        zIndexOffset: isSelected ? 1000 : 0,
      })
      const selectFromMap = () => {
        mapClickedVenueId.current = venue.id
        onSelectRef.current(venue.id)
      }
      pin.on('click', (event) => {
        event.originalEvent?.stopPropagation()
        selectFromMap()
      }).addTo(group)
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
          selectFromMap()
        })
      }
      markers.current.set(venue.id, { pin, pinSport })
    }
  }, [])

  useEffect(() => {
    const element = container.current
    if (!element) return
    const animate = !prefersReducedMotion()
    const instance = createMap(element, {
      zoomControl: false,
      scrollWheelZoom: true,
      wheelDebounceTime: 40,
      wheelPxPerZoomLevel: 85,
      zoomSnap: 0.5,
      zoomDelta: 0.5,
      zoomAnimation: animate,
      fadeAnimation: animate,
      markerZoomAnimation: animate,
      inertia: animate,
    })
    map.current = instance
    instance.attributionControl.setPrefix(false)

    const tiles = tileLayer(OSM_TILE_URL, {
      maxZoom: 19,
      attribution: TILE_ATTRIBUTION,
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(instance)

    let loaded = false
    tiles.on('tileload', () => { loaded = true; setTilesUnavailable(false) })
    tiles.on('tileerror', () => { if (!loaded) setTilesUnavailable(true) })
    tiles.on('loading', () => { loaded = false })

    instance.on('zoomend moveend', renderMarkers)
    instance.on('click', () => {
      if (selectedRef.current) onCloseRef.current()
    })

    instance.on('locationfound', ({ latlng }) => {
      userLocation.current?.remove()
      userLocation.current = circleMarker(latlng, { radius: 7, color: '#ffffff', fillColor: '#2364d2', fillOpacity: 1 })
        .bindTooltip('Mein Standort').addTo(instance)
      instance.setView(latlng, 14, { animate: !prefersReducedMotion(), duration: 0.4 })
      setLocating(false)
    })
    instance.on('locationerror', () => {
      setLocating(false)
      setLocationMessage('Standort derzeit nicht verfügbar. Du kannst die Karte weiter manuell verwenden.')
    })

    const resizeObserver = new ResizeObserver(() => {
      instance.invalidateSize({ pan: false })
      renderMarkers()
    })
    resizeObserver.observe(element)

    return () => {
      resizeObserver.disconnect()
      instance.off('zoomend moveend', renderMarkers)
      layerGroup.current?.remove()
      layerGroup.current = null
      markers.current.clear()
      instance.stopLocate()
      instance.stop()
      instance.remove()
      map.current = null
      userLocation.current = null
    }
  }, [renderMarkers])

  useEffect(() => {
    const instance = map.current
    if (!instance) return
    const frameKey = `${city}:${activeSport ?? 'all'}:${venues.length <= 20 ? venues.map((v) => v.id).join(',') : 'wide'}`
    if (lastFramedKey.current !== frameKey) {
      lastFramedKey.current = frameKey
      framePlaces(instance, city, venues, false)
    }
    renderMarkers()
  }, [city, venues, activeSport, renderMarkers])

  // Calm selection handling: highlight in-place without tearing down markers or jumping zoom!
  useEffect(() => {
    const instance = map.current
    if (!instance) return
    const selectedId = selected?.id
    const fromDirectMapClick = Boolean(selectedId && mapClickedVenueId.current === selectedId)
    mapClickedVenueId.current = null

    if (selected && !markers.current.has(selected.id)) {
      // Selected venue was inside a cluster or came from the list: render so its pin is promoted out of any cluster.
      renderMarkers()
    } else {
      syncSelectionStyles(selectedId)
    }

    if (!selected) return
    const animate = !prefersReducedMotion()
    const size = instance.getSize()

    if (fromDirectMapClick) {
      // Keep current zoom level; only pan smoothly if the bottom detail card or edge would obscure the pin.
      const pinPt = instance.latLngToContainerPoint(selected.position)
      const [dx, dy] = computeSafePanOffset(pinPt, { width: size.x, height: size.y })
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        instance.panBy([dx, dy], { animate, duration: 0.32, easeLinearity: 0.25 })
      }
      return
    }

    // Selected externally (e.g. "Auf Karte" from List): smoothly center slightly above the bottom detail card.
    const targetZoom = Math.max(instance.getZoom(), 14.5)
    const targetProjected = instance.project(selected.position, targetZoom)
    const cardOffsetY = Math.min(72, Math.round(size.y * 0.16))
    const adjustedCenter = instance.unproject(point(targetProjected.x, targetProjected.y + cardOffsetY), targetZoom)
    instance.setView(adjustedCenter, targetZoom, { animate, duration: 0.4 })
  }, [selected, selection, renderMarkers, syncSelectionStyles])

  const recenter = useCallback(() => {
    if (!map.current) return
    framePlaces(map.current, city, venues, !prefersReducedMotion())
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
            onClick={() => map.current?.zoomIn(1, { animate: !prefersReducedMotion() })}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="spx-map-control-btn"
            aria-label="Verkleinern"
            title="Verkleinern"
            onClick={() => map.current?.zoomOut(1, { animate: !prefersReducedMotion() })}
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
                {selected.courtCount && selected.courtCount > 1 && (
                  <span className="spx-court-count-pill">{selected.courtCount} Plätze</span>
                )}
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
                  {selected.booking?.label ?? 'Website / Info'} <ExternalLink size={14} aria-hidden="true" />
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
