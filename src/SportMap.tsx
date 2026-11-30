import { useEffect, useRef, useState } from 'react'
import { circleMarker, control, divIcon, featureGroup, latLngBounds, map as createMap, marker, tileLayer } from 'leaflet'
import type { CircleMarker, Map as LeafletMap, Marker } from 'leaflet'
import { Crosshair, MapPin } from 'lucide-react'
import { cityCenters, type City, type Venue } from './discoveryData'
import 'leaflet/dist/leaflet.css'

const markerIcon = divIcon({ className: 'spx-real-pin', html: '<span></span>', iconSize: [32, 35], iconAnchor: [16, 28] })

function framePlaces(map: LeafletMap, city: City, venues: readonly Venue[]) {
  if (venues.length === 0) map.setView(cityCenters[city], 12, { animate: false })
  else map.fitBounds(latLngBounds(venues.map(({ position }) => position)), { padding: [26, 26], maxZoom: 14, animate: false })
}

export default function SportMap({ city, venues, selected, selection, onSelect }: {
  city: City
  venues: readonly Venue[]
  selected: Venue | undefined
  selection: { id: string } | null
  onSelect: (id: string) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<LeafletMap | null>(null)
  const markers = useRef(new Map<string, Marker>())
  const userLocation = useRef<CircleMarker | null>(null)
  const [tilesUnavailable, setTilesUnavailable] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locationMessage, setLocationMessage] = useState('')

  useEffect(() => {
    const element = container.current
    if (!element) return
    const instance = createMap(element, { zoomControl: false, scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false })
    map.current = instance
    control.zoom({ zoomInTitle: 'Vergrößern', zoomOutTitle: 'Verkleinern' }).addTo(instance)
    instance.attributionControl.setPrefix(false)
    const tiles = tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(instance)

    let loaded = false
    tiles.on('tileload', () => { loaded = true; setTilesUnavailable(false) })
    tiles.on('tileerror', () => { if (!loaded) setTilesUnavailable(true) })
    tiles.on('loading', () => { loaded = false })
    instance.on('locationfound', ({ latlng }) => {
      userLocation.current?.remove()
      userLocation.current = circleMarker(latlng, { radius: 7, color: '#fff', fillColor: '#2364d2', fillOpacity: 1 })
        .bindTooltip('Mein Standort').addTo(instance)
      instance.setView(latlng, 14, { animate: false })
      setLocating(false)
    })
    instance.on('locationerror', () => {
      setLocating(false)
      setLocationMessage('Standort derzeit nicht verfügbar. Du kannst die Karte weiter manuell verwenden.')
    })
    const observer = new ResizeObserver(() => instance.invalidateSize({ pan: false }))
    observer.observe(element)

    return () => {
      observer.disconnect()
      instance.stopLocate()
      instance.remove()
      map.current = null
      userLocation.current = null
    }
  }, [])

  useEffect(() => {
    const instance = map.current
    if (!instance) return
    framePlaces(instance, city, venues)
    const group = featureGroup().addTo(instance)
    for (const venue of venues) {
      const pin = marker(venue.position, { icon: markerIcon, title: venue.name, alt: venue.name })
      pin.on('click', () => onSelect(venue.id)).addTo(group)
      const element = pin.getElement()
      element?.setAttribute('aria-label', venue.name)
      element?.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        event.stopPropagation()
        onSelect(venue.id)
      })
      markers.current.set(venue.id, pin)
    }
    return () => { group.remove(); markers.current.clear() }
  }, [city, venues, onSelect])

  useEffect(() => {
    for (const [id, pin] of markers.current) {
      const active = id === selected?.id
      const element = pin.getElement()
      element?.classList.toggle('spx-real-pin--active', active)
      element?.setAttribute('aria-pressed', String(active))
      pin.setZIndexOffset(active ? 1000 : 0)
    }
    if (selected && map.current) map.current.setView(selected.position, Math.max(map.current.getZoom(), 14), { animate: false })
  }, [selected, selection, venues])

  return <div className="spx-real-map-panel">
    <div ref={container} className="spx-real-map" role="region" aria-label={`Sportstättenkarte ${city}`} />
    <div className="spx-map-actions">
      <button type="button" className="spx-compact" onClick={() => { if (map.current) framePlaces(map.current, city, venues) }}><MapPin size={15} /> Übersicht</button>
      <button type="button" className="spx-compact" disabled={locating} onClick={() => {
        setLocationMessage('')
        setLocating(true)
        map.current?.locate({ timeout: 8000, maximumAge: 120000 })
      }}><Crosshair size={15} /> {locating ? 'Suche …' : 'Mein Standort'}</button>
    </div>
    {tilesUnavailable && <p className="spx-source-note" role="status">Die Hintergrundkarte ist gerade nicht erreichbar. Adressen und Routen findest du in der Liste.</p>}
    {locationMessage && <p className="spx-source-note" role="status">{locationMessage}</p>}
  </div>
}
