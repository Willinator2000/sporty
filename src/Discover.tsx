import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  ArrowDownUp, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronRight,
  CircleDot, Clock3, CreditCard, ExternalLink, Footprints, Grip, Heart, MapPin, Medal, Shirt,
  Pause, Play, Plus, Radio, ShoppingBag, Star, Trophy, X,
} from 'lucide-react'
import { cities, equipment, sourceCheckDate, type City } from './discoveryData'
import { OfficialRankings } from './OfficialRankings'
import type { PlaceFilter as PlacesReturnFilter, PlacesView } from './placesReturn'
import { coreRoundSports, describeSport, isFeaturedSport, type CoreRoundSport, type Sport as SportId } from './sports'
import {
  computeTournamentStatus,
  formatFreshnessBadge,
  formatTournamentDateRange,
  sortTournaments,
  tournaments,
  tournamentsBySport,
  tournamentStatusLabel,
} from './sportRankings'
import { getSportPresentation } from './sportPersonalization'
import { CitySelect, VerifiedPlaces } from './VerifiedPlaces'
import './discover.css'

export type ExploreSection = 'bookings' | 'market' | 'events' | 'rankings'
type Sport = 'tennis' | 'bjj'
type PlaceKind = 'facility' | 'club' | 'coach'
type PlaceFilter = PlaceKind | 'all' | 'courts'
const surfaceLabels = {
  clay: 'Sand',
  hard: 'Hartplatz',
  carpet: 'Teppich',
} as const
type Surface = keyof typeof surfaceLabels
type CourtRental = {
  beginnerFriendly: boolean
  gear: boolean
  surface: Surface
  covered: boolean
  weekday: string[]
  weekend: string[]
}
type Place = {
  id: string
  name: string
  sport: Sport
  city: City
  district: string
  kind: PlaceKind
  about: string
  price: number
  stars: string
  rental?: CourtRental
}
type Booking = { placeId: string; day: string; time: string; code: string }
type BookingSelection = { place: Place; day?: string; time?: string }

const sections = [
  { id: 'bookings', label: 'Orte & Buchung', icon: MapPin },
  { id: 'market', label: 'Marktplatz', icon: ShoppingBag },
  { id: 'events', label: 'Turniere', icon: Radio },
  { id: 'rankings', label: 'Bestenlisten', icon: Trophy },
] as const

const supportedCity = (name?: string) => cities.find((city) => city === name) ?? 'Berlin'
const sportName = { tennis: 'Tennis', bjj: 'BJJ' }
const cityZone: Record<City, string> = {
  Berlin: 'Europe/Berlin', London: 'Europe/London', Paris: 'Europe/Paris', Barcelona: 'Europe/Madrid',
  'New York': 'America/New_York', 'São Paulo': 'America/Sao_Paulo', Tokyo: 'Asia/Tokyo',
}
const standardTimes = ['10:00', '12:30', '15:00', '17:30', '19:00']
const courtA: CourtRental = {
  beginnerFriendly: true, gear: true, surface: 'clay', covered: false, weekday: ['10:00', '15:00', '17:30'], weekend: ['10:00', '12:30', '19:00'],
}
const cityAreas: Record<City, [string, string, string]> = {
  Berlin: ['PRENZLAUER BERG', 'MITTE', 'NEUKÖLLN'],
  London: ['CAMDEN', 'CENTRAL', 'SOUTHWARK'],
  Paris: ['MONTMARTRE', 'CENTRE', 'BELLEVILLE'],
  Barcelona: ['GRÀCIA', 'EIXAMPLE', 'POBLENOU'],
  'New York': ['UPPER EAST SIDE', 'MANHATTAN', 'BROOKLYN'],
  'São Paulo': ['PERDIZES', 'CENTRO', 'VILA MARIANA'],
  Tokyo: ['SHINJUKU', 'CHIYODA', 'SHIBUYA'],
}
const placeNames: Record<City, Record<Sport, [string, string, string]>> = {
  Berlin: {
    tennis: ['Spree Courts', 'Grünwerk Tennisclub', 'Jana · Tennis-Coaching'],
    bjj: ['Kreuzmatte BJJ', 'Dojo am Kanal', 'Mika · Grappling-Coaching'],
  },
  London: {
    tennis: ['Regent Courts', 'Camden Tennis Collective', 'Isla · Tennis Coaching'],
    bjj: ['Northbank Grappling', 'Southbank Jiu-Jitsu', 'Rafi · Grappling Coaching'],
  },
  Paris: {
    tennis: ['Montmartre Courts', 'Rive Droite Tennis', 'Camille · Tennis Coaching'],
    bjj: ['Belleville BJJ', 'Jiu-Jitsu Lumière', 'Noé · Grappling Coaching'],
  },
  Barcelona: {
    tennis: ['Gràcia Courts', 'Mar Blau Tennis Club', 'Laia · Tennis Coaching'],
    bjj: ['Poblenou Jiu-Jitsu', 'Barcelona Mat Club', 'Iker · Grappling Coaching'],
  },
  'New York': {
    tennis: ['East River Courts', 'Cityline Racquet Club', 'Sam · Tennis Coaching'],
    bjj: ['Eastside BJJ', 'Brooklyn Mat Club', 'Jules · Grappling Coaching'],
  },
  'São Paulo': {
    tennis: ['Parque Azul Courts', 'Clube Tênis Horizonte', 'Lia · Tennis Coaching'],
    bjj: ['Academia Horizonte BJJ', 'Clube da Guarda', 'Caio · Grappling Coaching'],
  },
  Tokyo: {
    tennis: ['Shinjuku Urban Courts', 'Hikari Tennis Club', 'Aoi · Tennis Coaching'],
    bjj: ['Shibuya Grappling', 'Tokyo Tatami Club', 'Ren · Grappling Coaching'],
  },
}
const berlinCourts: Place[] = [
  { id: 'Berlin-tennis-rental-rixdorf', name: 'Rixdorf Racket Hall', sport: 'tennis', city: 'Berlin', district: 'Neukölln', kind: 'facility', about: 'Halle · Hartplatz', price: 28, stars: '4,8',
    rental: { beginnerFriendly: false, gear: true, surface: 'hard', covered: true, weekday: ['12:30', '17:30', '19:00'], weekend: ['15:00', '17:30', '19:00'] } },
  { id: 'Berlin-tennis-rental-linie', name: 'Linie 3 Courts', sport: 'tennis', city: 'Berlin', district: 'Mitte', kind: 'facility', about: 'Halle · Teppich', price: 22, stars: '4,7',
    rental: { beginnerFriendly: true, gear: false, surface: 'carpet', covered: true, weekday: ['10:00', '12:30', '15:00'], weekend: ['10:00', '15:00'] } },
]
const places: Place[] = [...cities.flatMap((city) => (['tennis', 'bjj'] as const).flatMap((sport) => {
  const kinds: PlaceKind[] = ['facility', 'club', 'coach']
  const descriptions = sport === 'tennis'
    ? ['Outdoor · Sandplatz', 'Vereinstraining · Einzel & Doppel', 'Einzeltraining · alle Spielniveaus']
    : ['Open Mat · Gi & No-Gi', 'Gruppentraining · alle Gürtel', 'Privatstunde · Technik & Sparring']
  return placeNames[city][sport].map((name, index) => ({
    id: `${city}-${sport}-${index}`,
    name, sport, city,
    district: cityAreas[city][index].toLocaleLowerCase('de'),
    kind: kinds[index],
    about: descriptions[index],
    price: (sport === 'tennis' ? [24, 18, 42] : [12, 16, 38])[index],
    stars: ['4,9', '4,8', '5,0'][index],
    rental: sport === 'tennis' && index === 0 ? courtA : undefined,
  }))
})), ...berlinCourts]

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 })
const prettyDate = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
const dayDate = (day: string) => new Date(`${day}T12:00:00`)

function cityClock(city: City) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: cityZone[city], year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date())
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ''
  return { day: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
}

function nextDay(day: string, days = 1) {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function availableTimes(place: Place, day: string, bookings: Booking[], clock: ReturnType<typeof cityClock>) {
  if (!day || day < clock.day) return []
  const weekday = dayDate(day).getDay()
  if (Number.isNaN(weekday)) return []
  const times = place.rental ? (weekday === 0 || weekday === 6 ? place.rental.weekend : place.rental.weekday) : standardTimes
  return times.filter((time) => (day !== clock.day || time > clock.time)
    && !bookings.some((booking) => booking.placeId === place.id && booking.day === day && booking.time === time))
}

function readStorage<T>(key: string, initialValue: T): T {
  try {
    const value = localStorage.getItem(key)
    return value === null ? initialValue : JSON.parse(value) as T
  } catch {
    return initialValue
  }
}

function useSaved<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => readStorage(key, initialValue))
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Keep the session usable when storage is unavailable. */ }
  }, [key, value])
  return [value, setValue] as const
}

function Drawer({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const element = dialog.current
    const opener = document.activeElement
    element?.showModal()
    closeButton.current?.focus()
    return () => {
      element?.close()
      if (opener instanceof HTMLElement && opener !== document.body) requestAnimationFrame(() => {
        if (opener.isConnected && !document.querySelector('dialog[open]')) opener.focus({ preventScroll: true })
      })
    }
  }, [])
  return (
    <dialog ref={dialog} className="spx-drawer" aria-label={title} onClose={onClose} onClick={(event) => {
      if (event.target === event.currentTarget) event.currentTarget.close()
    }}>
      <div className="spx-drawer-head">
        <h3>{title}</h3>
        <button ref={closeButton} className="spx-icon" type="button" onClick={() => dialog.current?.close()} aria-label="Schließen"><X size={20} /></button>
      </div>
      {children}
    </dialog>
  )
}

function DemoLabel({ children = 'DEMO' }: { children?: ReactNode }) {
  return <span className="spx-demo">{children}</span>
}

function FilterRow<T extends string>({ options, selected, onSelect, label }: {
  options: { id: T; label: string }[]
  selected: T
  onSelect: (option: T) => void
  label: string
}) {
  return <div className="spx-filters" role="group" aria-label={label}>
    {options.map(({ id, label: text }) => <button type="button" aria-pressed={selected === id} key={id} onClick={() => onSelect(id)}>{text}</button>)}
  </div>
}

function BookingDrawer({ selection, bookings, onBook, onClose }: {
  selection: BookingSelection
  bookings: Booking[]
  onBook: (booking: Booking) => boolean
  onClose: () => void
}) {
  const { place } = selection
  const now = cityClock(place.city)
  const days = [1, 2, 3].map((offset) => {
    const day = nextDay(now.day, offset)
    return { id: day, label: prettyDate.format(dayDate(day)) }
  })
  const [day, setDay] = useState(selection.day ?? days[0].id)
  const [time, setTime] = useState(selection.time ?? '')
  const [method, setMethod] = useState('wallet')
  const [stage, setStage] = useState<'slot' | 'payment' | 'confirmed'>('slot')
  const [confirmation, setConfirmation] = useState<Booking | null>(null)
  const [slotTaken, setSlotTaken] = useState(false)
  const selectedDate = dayDate(day)
  const dayLabel = Number.isNaN(selectedDate.getTime()) ? '' : prettyDate.format(selectedDate)
  const free = availableTimes(place, day, bookings, now)

  function changeDay(value: string) {
    setDay(value)
    setTime('')
    setSlotTaken(false)
  }

  function confirmBooking() {
    const booking = { placeId: place.id, day, time, code: `SP-${Math.random().toString(36).slice(2, 8).toUpperCase()}` }
    if (!onBook(booking)) {
      setSlotTaken(true)
      setTime('')
      setStage('slot')
      return
    }
    setConfirmation(booking)
    setStage('confirmed')
  }

  return <Drawer title={stage === 'payment' ? 'Zahlung' : stage === 'confirmed' ? 'Buchung bestätigt' : 'Termin wählen'} onClose={onClose}>
    <div className="spx-drawer-body">
      <DemoLabel>DEMO-BUCHUNG</DemoLabel>
      <h4>{place.name}</h4>
      {stage === 'slot' && <>
        <p>{place.about} · 60 Min. · {euro.format(place.price)}. Zeiten am Veranstaltungsort.</p>
        {place.rental ? <label className="spx-filter-field">
          <span><CalendarDays size={15} /> Datum</span>
          <input type="date" min={now.day} value={day} onChange={(event) => changeDay(event.target.value)} />
        </label> : <FilterRow label="Tag" options={days} selected={day} onSelect={changeDay} />}
        <div className="spx-slots" aria-label="Uhrzeit">
          {standardTimes.map((value) => <button type="button" key={value} disabled={!free.includes(value)} aria-pressed={time === value} onClick={() => { setTime(value); setSlotTaken(false) }}>{value}</button>)}
        </div>
        {slotTaken && <p role="alert">Dieser Termin ist inzwischen vergeben. Wähle eine andere Uhrzeit.</p>}
        {day && !free.length && <p>Für diesen Tag sind keine Termine frei.</p>}
        <button className="spx-primary" type="button" disabled={!free.includes(time)} onClick={() => setStage('payment')}>Weiter zur Zahlung <ArrowRight size={17} /></button>
      </>}
      {stage === 'payment' && <>
        <p>{dayLabel} · {time} Uhr · 60 Min.</p>
        <div className="spx-pay-methods">
          {[['wallet', 'Demo-Wallet'], ['card', 'Demo-Karte']].map(([id, label]) => (
            <label key={id}><CreditCard size={17} /> {label}<input type="radio" name="sporty-payment" checked={method === id} onChange={() => setMethod(id)} /></label>
          ))}
        </div>
        <p>Die Demo belastet kein Zahlungsmittel.</p>
        <button className="spx-primary" type="button" onClick={confirmBooking}>{euro.format(place.price)} als Demo zahlen <ArrowRight size={17} /></button>
        <button className="spx-text-button" type="button" onClick={() => setStage('slot')}>Termin ändern</button>
      </>}
      {stage === 'confirmed' && confirmation && <>
        <div className="spx-confirmation" role="status">
          <Check size={23} />
          <div><strong>{dayLabel} · {time} Uhr</strong><p>Demo-Reservierung {confirmation.code}</p></div>
        </div>
        <button className="spx-primary" type="button" onClick={onClose}>Fertig <Check size={17} /></button>
      </>}
    </div>
  </Drawer>
}

function DemoBookings({ sport, city, onCityChange, initialKind }: {
  sport: Sport | null
  city: City
  onCityChange: (city: City) => void
  initialKind?: PlaceFilter
}) {
  const [kind, setKind] = useState<PlaceFilter>(initialKind ?? (sport === 'tennis' ? 'courts' : 'all'))
  const [selected, setSelected] = useState<BookingSelection | null>(null)
  const [day, setDay] = useState(() => nextDay(cityClock(city).day))
  const [startTime, setStartTime] = useState('')
  const [beginner, setBeginner] = useState(false)
  const [gear, setGear] = useState(false)
  const [surface, setSurface] = useState<Surface | ''>('')
  const [covered, setCovered] = useState<'outdoor' | 'indoor' | ''>('')
  const [bookings, setBookings] = useSaved<Booking[]>('sporty.discover.bookings', [])
  const now = cityClock(city)
  const courtSearch = kind === 'courts'
  const results = places
    .filter((place) => place.city === city && (!sport || place.sport === sport))
    .filter((place) => courtSearch
      ? place.rental && (!beginner || place.rental.beginnerFriendly) && (!gear || place.rental.gear)
        && (!surface || place.rental.surface === surface) && (!covered || place.rental.covered === (covered === 'indoor'))
      : kind === 'all' || place.kind === kind)
    .map((place) => {
      const times = courtSearch ? availableTimes(place, day, bookings, now).filter((time) => !startTime || time === startTime) : []
      return { place, times }
    })
    .filter(({ times }) => !courtSearch || times.length > 0)
  const filters: { id: PlaceFilter; label: string }[] = [
    ...(sport === 'tennis' ? [{ id: 'courts', label: 'Tennisplätze' } as const] : []),
    { id: 'all', label: 'Alle Orte' },
    ...(sport === 'tennis' ? [] : [{ id: 'facility', label: sport === 'bjj' ? 'Open Mats' : 'Plätze & Matten' } as const]),
    ...(sport ? [] : [{ id: 'courts', label: 'Tennisplätze' } as const]),
    { id: 'club', label: sport === 'bjj' ? 'Gyms' : sport === 'tennis' ? 'Vereine' : 'Vereine & Gyms' },
    { id: 'coach', label: 'Trainer' },
  ]

  return <>
    <div className="spx-section-heading"><h2>Buchungsdemo</h2><CitySelect city={city} onChange={(value) => {
      onCityChange(value)
      const newDay = cityClock(value).day
      if (day < newDay) setDay(nextDay(newDay))
    }} /></div>
    <FilterRow options={filters} selected={kind} onSelect={(value) => { setKind(value) }} label="Ort filtern" />
    {courtSearch && <div className="spx-court-filters">
      <div className="spx-court-datetime">
        <label className="spx-filter-field">
          <span><CalendarDays size={15} /> Datum</span>
          <input type="date" min={now.day} value={day} onChange={(event) => { setDay(event.target.value) }} />
        </label>
        <label className="spx-filter-field">
          <span><Clock3 size={15} /> Startzeit</span>
          <select value={startTime} onChange={(event) => { setStartTime(event.target.value) }}>
            <option value="">Alle Uhrzeiten</option>
            {standardTimes.map((time) => <option value={time} key={time}>{time} Uhr</option>)}
          </select>
        </label>
      </div>
      <div className="spx-court-datetime">
        <label className="spx-filter-field">
          <span>Untergrund</span>
          <select value={surface} onChange={(event) => { setSurface(event.target.value as Surface | '') }}>
            <option value="">Alle Beläge</option>
            {Object.entries(surfaceLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
        <label className="spx-filter-field">
          <span>Platztyp</span>
          <select value={covered} onChange={(event) => { setCovered(event.target.value as 'outdoor' | 'indoor' | '') }}>
            <option value="">Halle & draußen</option>
            <option value="indoor">Halle</option>
            <option value="outdoor">Draußen</option>
          </select>
        </label>
      </div>
      <div className="spx-filters" role="group" aria-label="Platzmerkmale">
        <button type="button" aria-pressed={beginner} onClick={() => { setBeginner(!beginner) }}>{beginner && <Check size={14} />} Anfängerfreundlich</button>
        <button type="button" aria-pressed={gear} onClick={() => { setGear(!gear) }}>{gear && <Check size={14} />} Schläger vor Ort</button>
      </div>
    </div>}
    {courtSearch && <div className="spx-list-header spx-court-results">
      <div aria-live="polite"><h3>{results.length === 1 ? '1 freier Platz' : `${results.length} freie Plätze`}</h3><span>Demo-Verfügbarkeit · 60 Min.</span></div>
    </div>}
    {!courtSearch && <div className="spx-list-header"><h3>{results.length} Demo-Angebote</h3><span>Beispieldaten</span></div>}
    {courtSearch && !results.length && <div className="spx-empty spx-court-empty"><CalendarDays size={23} /><p>{day ? 'Für diese Auswahl gibt es keinen Demo-Platz.' : 'Wähle ein Datum, um Demo-Zeiten zu sehen.'}</p>
      <button className="spx-compact" type="button" onClick={() => { setDay(nextDay(now.day)); setStartTime(''); setBeginner(false); setGear(false); setSurface(''); setCovered('') }}>Suche zurücksetzen</button>
    </div>}
    <div className="spx-place-list">
      {results.map(({ place, times }) => (
        <article className={`spx-place${courtSearch ? ' spx-court-card' : ''}`} key={place.id}>
          <div className={`spx-place-icon spx-place-icon--${place.sport}`}>{place.kind === 'coach' ? <Medal size={21} /> : <MapPin size={21} />}</div>
          <div className="spx-place-copy">
            <h4>{place.name}</h4>
            <span>{sportName[place.sport]} · <span className="spx-district">{place.district}</span></span>
            <span>{place.about}</span>
            <small><Star size={12} fill="currentColor" /> {place.stars}{!courtSearch && <><b>·</b> ab {euro.format(place.price)}</>}</small>
          </div>
          {courtSearch ? <span className="spx-court-price">{euro.format(place.price)}<small>pro Stunde</small></span>
            : <button className="spx-compact" type="button" onClick={() => setSelected({ place })} aria-label={`${place.name} buchen`}>Buchen <ArrowUpRight size={15} /></button>}
          {courtSearch && <div className="spx-court-details">
            <div className="spx-court-times" role="group" aria-label={`Freie Zeiten bei ${place.name}`}>
              {times.map((time) => <button type="button" key={time} onClick={() => setSelected({ place, day, time })} aria-label={`${place.name} um ${time} Uhr buchen`}>{time} <ArrowUpRight size={14} /></button>)}
            </div>
            {(place.rental?.beginnerFriendly || place.rental?.gear) && <div className="spx-court-features">
              {place.rental.beginnerFriendly && <span>Anfängerfreundlich</span>}
              {place.rental.gear && <span>Schläger vor Ort</span>}
            </div>}
          </div>}
        </article>
      ))}
    </div>
    {bookings.length > 0 && <div className="spx-recent">
      <h3>Deine Demo-Buchungen</h3>
      {bookings.map((item) => <div key={item.code}><Check size={16} /><p><strong>{places.find((place) => place.id === item.placeId)?.name}</strong><span>{prettyDate.format(new Date(`${item.day}T12:00:00`))} · {item.time} Uhr · {item.code}</span></p></div>)}
    </div>}
    {selected && <BookingDrawer selection={selected} bookings={bookings} onBook={(booking) => {
      const existing = readStorage<Booking[]>('sporty.discover.bookings', bookings)
      if (!availableTimes(selected.place, booking.day, existing, cityClock(selected.place.city)).includes(booking.time)) {
        setBookings(existing)
        return false
      }
      const next = [...existing, booking]
      try { localStorage.setItem('sporty.discover.bookings', JSON.stringify(next)) } catch { /* The reservation remains available in this session. */ }
      setBookings(next)
      return true
    }} onClose={() => setSelected(null)} />}
  </>
}

type Listing = {
  id: string
  sport: Sport
  title: string
  detail: string
  price: number
  seller: string
  kind: 'used'
  item: 'racket' | 'bag' | 'gi' | 'belt'
  rating?: string
  reviews?: number
}
const inventory: Listing[] = [
  { id: 'm-1', sport: 'tennis', title: 'Graphit-Schläger 300 g', detail: 'Sehr gut · Berlin', price: 85, seller: 'Nora E.', kind: 'used', item: 'racket', rating: '4,9', reviews: 18 },
  { id: 'm-2', sport: 'tennis', title: 'Tennistasche für 6 Schläger', detail: 'Gut · Berlin', price: 32, seller: 'Ben T.', kind: 'used', item: 'bag', rating: '4,8', reviews: 8 },
  { id: 'm-3', sport: 'bjj', title: 'BJJ-Gi · A2', detail: 'Wie neu · Berlin', price: 55, seller: 'Kaya M.', kind: 'used', item: 'gi', rating: '5,0', reviews: 12 },
  { id: 'm-4', sport: 'bjj', title: 'BJJ-Gürtel · Blau · A1', detail: 'Gut · London', price: 14, seller: 'Salma R.', kind: 'used', item: 'belt', rating: '4,9', reviews: 7 },
]

function ItemArt({ item }: { item: Listing['item'] }) {
  return <div aria-hidden="true" className={`spx-item-art spx-item-art--${item}`}><span /><i /></div>
}

function NewListing({ sport, city, onAdd, onClose }: { sport: Sport | null; city: City; onAdd: (listing: Listing) => void; onClose: () => void }) {
  const [itemSport, setItemSport] = useState<Sport>(sport ?? 'tennis')
  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title')).trim()
    if (!title) return
    const condition = String(data.get('condition'))
    const item = String(data.get('item')) as Listing['item']
    onAdd({
      id: crypto.randomUUID(), sport: itemSport, title, detail: `${condition} · ${city}`,
      price: Number(data.get('price')), seller: 'Mein Profil', kind: 'used', item,
    })
  }

  return <Drawer title="Anzeige erstellen" onClose={onClose}>
    <form className="spx-drawer-body spx-ad-form" onSubmit={publish}>
      <label>Titel<input required name="title" placeholder="z. B. Schläger in sehr gutem Zustand" maxLength={65} /></label>
      {!sport && <label>Sportart<select value={itemSport} onChange={(event) => setItemSport(event.target.value as Sport)}><option value="tennis">Tennis</option><option value="bjj">BJJ</option></select></label>}
      <label>Artikeltyp
        <select key={itemSport} name="item">
          {itemSport === 'tennis' ? <><option value="racket">Schläger</option><option value="bag">Tasche</option></> : <><option value="gi">Gi</option><option value="belt">Gürtel</option></>}
        </select>
      </label>
      <div className="spx-ad-fields">
        <label>Zustand<select name="condition"><option>Wie neu</option><option>Sehr gut</option><option>Gut</option><option>Gebraucht</option></select></label>
        <label>Preis in €<input required name="price" type="number" min="1" max="9999" step="0.01" placeholder="45" /></label>
      </div>
      <button className="spx-primary" type="submit">Demo-Anzeige veröffentlichen <Plus size={17} /></button>
    </form>
  </Drawer>
}

const productIcons = { racket: CircleDot, ball: CircleDot, shoe: Footprints, grip: Grip, gi: Shirt, shirt: Shirt, shorts: ShoppingBag }

function Market({ sport, city, onMessage, shared }: { sport: Sport | null; city: City; onMessage: (name: string) => void; shared: boolean }) {
  const [filter, setFilter] = useState<'used' | 'new' | 'saved'>('new')
  const [order, setOrder] = useState<'default' | 'price'>('default')
  const [saved, setSaved] = useSaved<string[]>('sporty.discover.market.saved', [])
  const [newListings, setNewListings] = useSaved<Listing[]>('sporty.discover.market.items', [])
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState<Listing | null>(null)
  const products = filter === 'used' ? [] : equipment.filter((item) =>
    (!sport || item.sport === sport) && (filter !== 'saved' || saved.includes(item.id)),
  )
  const listings = shared || filter === 'new' ? [] : [...newListings, ...inventory].filter((item) =>
    (!sport || item.sport === sport) && (filter !== 'saved' || saved.includes(item.id)),
  )
  if (order === 'price') listings.sort((a, b) => a.price - b.price)

  function toggleSave(id: string) {
    setSaved((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id])
  }

  return <>
    <div className="spx-section-heading"><h2>Ausrüstung</h2>{filter === 'used' && <button className="spx-compact" type="button" onClick={() => setCreating(true)}><Plus size={17} /> Anzeige</button>}</div>
    <div className="spx-market-toolbar">
      <FilterRow options={[
        { id: 'new', label: 'Neu' },
        ...(!shared ? [{ id: 'used', label: 'Gebraucht · Demo' } as const] : []),
        { id: 'saved', label: 'Gespeichert' },
      ]} selected={filter} onSelect={setFilter} label="Marktplatz filtern" />
      {filter === 'used' && <button className="spx-icon" type="button" aria-label="Nach Preis sortieren" aria-pressed={order === 'price'} onClick={() => setOrder(order === 'default' ? 'price' : 'default')}><ArrowDownUp size={17} /></button>}
    </div>
    {filter === 'new' && <p className="spx-source-note">Produktlinks geprüft am {sourceCheckDate}. Preis, Größen und Lagerbestand stehen beim Anbieter.</p>}
    {filter === 'used' && <p className="spx-source-note">Die Gebrauchtangebote und Bewertungen sind Beispiele. Deine Demo-Anzeigen werden auf diesem Gerät gespeichert.</p>}
    {products.length === 0 && listings.length === 0 && <div className="spx-empty"><Heart size={23} /><span>Hier erscheinen deine gespeicherten Artikel.</span></div>}
    <div className="spx-market-grid">
      {products.map((item) => {
        const Icon = productIcons[item.type]
        return <article key={item.id} className="spx-listing spx-verified-equipment">
          <div className={`spx-listing-visual spx-listing-visual--${item.sport}`}>
            <span className="spx-product-icon" aria-hidden="true"><Icon size={36} strokeWidth={1.4} /></span>
            <button type="button" className="spx-favorite" aria-label={`${item.name} speichern`} aria-pressed={saved.includes(item.id)} onClick={() => toggleSave(item.id)}>
              <Heart size={17} fill={saved.includes(item.id) ? 'currentColor' : 'none'} />
            </button>
          </div>
          <div className="spx-listing-copy"><span>{sportName[item.sport]} · {item.label}</span><strong>{item.name}</strong><small>{item.description}</small></div>
          <a className="spx-source-link" href={item.href} target="_blank" rel="noopener noreferrer">{item.vendor} <ExternalLink size={14} /></a>
        </article>
      })}
      {listings.map((item) => <article key={item.id} className="spx-listing">
        <div className={`spx-listing-visual spx-listing-visual--${item.sport}`}>
          <ItemArt item={item.item} />
          <button type="button" className="spx-favorite" aria-label={`${item.title} speichern`} aria-pressed={saved.includes(item.id)} onClick={() => toggleSave(item.id)}>
            <Heart size={17} fill={saved.includes(item.id) ? 'currentColor' : 'none'} />
          </button>
        </div>
        <button className="spx-listing-copy" type="button" onClick={() => setSelected(item)}>
          <span>{sportName[item.sport]} · Demo</span><strong>{item.title}</strong><small>{item.detail}</small><b>{euro.format(item.price)}</b>
          {item.rating && <small><Star fill="currentColor" size={12} /> {item.rating} ({item.reviews})</small>}
        </button>
      </article>)}
    </div>
    {creating && <NewListing sport={sport} city={city} onClose={() => setCreating(false)} onAdd={(item) => {
      setNewListings((items) => [item, ...items]); setCreating(false); setFilter('used')
    }} />}
    {selected && <Drawer title={selected.title} onClose={() => setSelected(null)}>
      <div className="spx-drawer-body">
        <DemoLabel>DEMO-ANGEBOT</DemoLabel>
        <h4>{euro.format(selected.price)}</h4>
        <p>{selected.detail}</p>
        {selected.rating && <div className="spx-review">
          <p className="spx-rating"><Star size={16} fill="currentColor" /> {selected.rating} · {selected.reviews} Beispielbewertungen</p>
          <blockquote>Schnelle Rückmeldung und unkomplizierte Übergabe.</blockquote>
        </div>}
        {selected.seller !== 'Mein Profil' && <button type="button" className="spx-primary" onClick={() => { onMessage(selected.seller); setSelected(null) }}>Nachricht an {selected.seller} <ArrowRight size={17} /></button>}
      </div>
    </Drawer>}
  </>
}

const events = [
  { id: 't-berlin', sport: 'tennis', city: 'Berlin', name: 'Berlin City Open', subtitle: 'Einzel · Sandplatz', status: 'LIVE-DEMO', face: 'Nora Engel', opponent: 'Mila Roth', score: ['3', '2'], venue: 'Spree Courts', date: 'Heute · 16:00' },
  { id: 'b-berlin', sport: 'bjj', city: 'Berlin', name: 'Berlin Mat Series', subtitle: 'No-Gi · Erwachsene', status: 'LIVE-DEMO', face: 'Kaya Mertens', opponent: 'Mika Aydin', score: ['4', '2'], venue: 'Kreuzmatte BJJ', date: 'Heute · 18:30' },
  { id: 't-london', sport: 'tennis', city: 'London', name: 'London Court Series', subtitle: 'Doppel · Hartplatz', status: 'GEPLANT', face: 'Isla Green', opponent: 'Mae Park', score: ['–', '–'], venue: 'Regent Courts', date: 'Morgen · 17:00' },
  { id: 't-barcelona', sport: 'tennis', city: 'Barcelona', name: 'Barcelona Clay Weekend', subtitle: 'Einzel · Sandplatz', status: 'GEPLANT', face: 'Laia Puig', opponent: 'Aina Martí', score: ['–', '–'], venue: 'Mar Blau Tennis Club', date: 'Morgen · 15:30' },
  { id: 'b-sao', sport: 'bjj', city: 'São Paulo', name: 'São Paulo Grappling Open', subtitle: 'Gi · Erwachsene', status: 'ERGEBNIS', face: 'Lia Santos', opponent: 'Ana Duarte', score: ['6', '2'], venue: 'Academia Horizonte BJJ', date: 'Gestern · 20:30' },
] as const

type DemoEvent = typeof events[number]

function drawCourt(context: CanvasRenderingContext2D, sport: Sport, progress: number) {
  const { width, height } = context.canvas
  const tennis = sport === 'tennis'
  context.clearRect(0, 0, width, height)
  context.fillStyle = tennis ? '#283932' : '#171927'
  context.fillRect(0, 0, width, height)
  context.fillStyle = tennis ? '#4b765e' : '#504877'
  context.fillRect(width * .16, height * .12, width * .68, height * .76)
  context.strokeStyle = tennis ? '#dae9d8' : '#a59cc6'
  context.lineWidth = 2
  context.strokeRect(width * .18, height * .15, width * .64, height * .7)
  context.beginPath()
  if (tennis) {
    context.moveTo(width / 2, height * .15)
    context.lineTo(width / 2, height * .85)
    context.moveTo(width * .18, height / 2)
    context.lineTo(width * .82, height / 2)
  } else {
    context.arc(width / 2, height / 2, height * .22, 0, Math.PI * 2)
  }
  context.stroke()
  const swing = Math.sin(progress * Math.PI * 7)
  const movement = Math.cos(progress * Math.PI * 9)
  const positions = tennis
    ? [[width * .30, height * (.5 + .22 * movement)], [width * .70, height * (.5 - .2 * movement)], [width * (.5 + .29 * swing), height * (.5 + .22 * movement)]]
    : [[width * (.46 + .1 * swing), height * (.47 + .11 * movement)], [width * (.54 + .1 * swing), height * (.54 + .11 * movement)]]
  positions.forEach(([x, y], index) => {
    context.beginPath()
    context.fillStyle = ['#eaf4da', '#eea887', '#d6f259'][index]
    context.arc(x, y, index === 2 ? 5 : 9, 0, Math.PI * 2)
    context.fill()
  })
}

function EventPlayer({ event }: { event: DemoEvent }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (context) drawCourt(context, event.sport, progress)
  }, [event.sport, progress])
  useEffect(() => {
    if (!playing) return
    let start: number | null = null
    let frame = 0
    const startProgress = progress
    function advance(now: number) {
      start ??= now
      const next = Math.min(startProgress + (now - start) / 18000, 1)
      setProgress(next)
      if (next < 1) frame = requestAnimationFrame(advance)
      else setPlaying(false)
    }
    frame = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(frame)
    // The playback session captures the starting position, which is updated separately on seek.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  return <div className="spx-replay">
    <canvas ref={canvas} width={540} height={260} aria-label={`Animierte ${sportName[event.sport]}-Illustration`} role="img" />
    <div className="spx-replay-overlay"><DemoLabel>SIMULIERTE WIEDERHOLUNG</DemoLabel></div>
    <div className="spx-replay-controls">
      <button type="button" className="spx-icon" aria-label={playing ? 'Pause' : 'Wiederholung abspielen'} onClick={() => {
        if (progress >= 1) setProgress(0)
        setPlaying((value) => !value)
      }}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
      <input type="range" min="0" max="1" step=".001" value={progress} aria-label="Position der Wiederholung" onChange={(change) => {
        setPlaying(false); setProgress(Number(change.target.value))
      }} />
      <span>0:{String(Math.floor(progress * 18)).padStart(2, '0')}</span>
    </div>
  </div>
}

function EventMedia({ event }: { event: DemoEvent }) {
  const [source, setSource] = useState<'clip' | 'replay'>('clip')
  const [unavailable, setUnavailable] = useState(false)
  const showReplay = source === 'replay' || unavailable
  return <div className="spx-event-media">
    {!unavailable && <FilterRow options={[{ id: 'clip', label: 'Demo-Clip' }, { id: 'replay', label: 'Matchgrafik' }]} selected={source} onSelect={setSource} label="Wiedergabe wählen" />}
    {showReplay ? <EventPlayer event={event} /> : <div className="spx-replay spx-demo-video">
      <video controls playsInline preload="metadata" poster={`/images/${event.sport}-feed.webp`} aria-label={`${sportName[event.sport]}-Democlip`} onError={() => setUnavailable(true)} src={`/images/${event.sport}-clip.mp4`} />
      <div className="spx-replay-overlay"><DemoLabel>DEMO-CLIP · AUFZEICHNUNG</DemoLabel></div>
    </div>}
  </div>
}

function Events({ sport, city }: { sport: Sport | null; city: City }) {
  const filtered = events.filter((event) => !sport || event.sport === sport)
  const [selectedId, setSelectedId] = useState<string>((filtered.find((event) => event.city === city) ?? filtered[0]).id)
  const [view, setView] = useState<'play' | 'schedule' | 'results'>('play')
  const event = filtered.find((item) => item.id === selectedId) || filtered[0]

  return <>
    <div className="spx-section-heading"><h2>Turniere</h2><DemoLabel>DEMOKALENDER</DemoLabel></div>
    <div className="spx-event-hero">
      <div className="spx-event-meta"><span><MapPin size={14} /> {event.city}</span><DemoLabel>{event.status}</DemoLabel></div>
      <h3>{event.name}</h3>
      <p>{event.subtitle} · {event.venue}</p>
      <FilterRow options={[{ id: 'play', label: 'Ansehen' }, { id: 'schedule', label: 'Spielplan' }, { id: 'results', label: 'Ergebnisse' }]} selected={view} onSelect={setView} label="Turnieransicht" />
      {view === 'play' && (event.status === 'GEPLANT'
        ? <div className="spx-empty"><CalendarDays size={23} /><span>Dieses Demoturnier startet {event.date.toLowerCase()}.</span></div>
        : <EventMedia key={event.id} event={event} />)}
      {view === 'schedule' && <div className="spx-event-schedule">
        <div><Clock3 size={18} /><span><strong>{event.date}</strong><small>{event.face} · {event.opponent}</small></span><DemoLabel>HALBFINALE</DemoLabel></div>
        <div><CalendarDays size={18} /><span><strong>Danach</strong><small>Finale · Paarung folgt</small></span></div>
      </div>}
      {view === 'results' && (event.status === 'GEPLANT'
        ? <div className="spx-empty"><Trophy size={23} /><span>Ergebnisse erscheinen nach dem ersten Spiel.</span></div>
        : <div className="spx-event-schedule">
          <div><span><strong>{event.face}</strong><small>{event.status === 'ERGEBNIS' ? 'Endstand' : 'Zwischenstand'}</small></span><strong>{event.score[0]}</strong></div>
          <div><span><strong>{event.opponent}</strong><small>{event.status === 'ERGEBNIS' ? 'Endstand' : 'Zwischenstand'}</small></span><strong>{event.score[1]}</strong></div>
        </div>)}
    </div>
    <div className="spx-list-header"><h3>Im Turnierkalender</h3><span>{filtered.length} Events</span></div>
    <div className="spx-event-list">
      {filtered.map((item) => <button key={item.id} type="button" aria-pressed={item.id === event.id} onClick={() => { setSelectedId(item.id); setView('play') }}>
        <CalendarDays size={19} /> <span><strong>{item.name}</strong><small>{item.city} · {item.date}</small></span><ChevronRight size={17} />
      </button>)}
    </div>
  </>
}

function Places({ sport, initialCity, initialFilter, shared, roundsPath, restoredView }: {
  sport: SportId | null
  initialCity: City
  initialFilter?: PlacesReturnFilter
  shared: boolean
  roundsPath?: string
  restoredView?: PlacesView
}) {
  const [showDemo, setShowDemo] = useState(false)
  const [city, setCity] = useState(restoredView?.city ?? initialCity)
  const demoSport = isFeaturedSport(sport) ? sport : null
  return <>
    {showDemo
      ? <DemoBookings sport={demoSport} city={city} onCityChange={setCity} initialKind={initialFilter === 'club' || initialFilter === 'all' ? initialFilter : undefined} />
      : <VerifiedPlaces sport={sport} city={city} onCityChange={setCity} initialFilter={initialFilter ?? 'all'}
          roundsPath={roundsPath} restoredView={restoredView} />}
    {!shared && (!sport || demoSport) && <div className="spx-demo-booking-switch">
      <button className="spx-compact" type="button" onClick={() => {
        setShowDemo(!showDemo)
        window.scrollTo(0, 0)
      }}>{showDemo ? 'Geprüfte Sportstätten anzeigen' : 'Buchung als Demo ausprobieren'}</button>
    </div>}
  </>
}

const tournamentSportFilters: { id: 'all' | CoreRoundSport; label: string }[] = [
  { id: 'all', label: 'Alle' },
  ...coreRoundSports.map((id) => ({ id, label: describeSport(id).label })),
]

function OfficialTournaments({ sport }: { sport: SportId | null }) {
  const [selectedSportFilter, setSelectedSportFilter] = useState<'all' | CoreRoundSport>('all')
  const baseItems = sport
    ? (tournamentsBySport[sport] ?? [])
    : selectedSportFilter === 'all'
      ? tournaments
      : (tournamentsBySport[selectedSportFilter] ?? [])

  if (sport && baseItems.length === 0) {
    return (
      <>
        <div className="spx-section-heading">
          <div>
            <h2>Turniere</h2>
            <p className="spx-sync-caption">Datenstand je Quelle</p>
          </div>
        </div>
        <div className="spx-empty">
          <Radio size={23} aria-hidden="true" /> Für {describeSport(sport).label} sind noch keine Turniere hinterlegt.
        </div>
      </>
    )
  }

  const sortedItems = sortTournaments(baseItems)
  const showSportLabel = sport === null && selectedSportFilter === 'all'

  return (
    <>
      <div className="spx-section-heading">
        <div>
          <h2>Turniere</h2>
          <p className="spx-sync-caption">Datenstand je Quelle</p>
        </div>
      </div>
      {sport === null && (
        <div className="spx-sport-pills spx-tournament-filters" role="group" aria-label="Turniere nach Sportart filtern">
          {tournamentSportFilters.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={selectedSportFilter === id}
              onClick={() => setSelectedSportFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="spx-tournament-list">
        {sortedItems.map((item) => {
          const status = computeTournamentStatus(item.startDate, item.endDate)
          return (
            <article key={item.id} className="spx-tournament-card">
              <div className="spx-tournament-meta">
                <div className="spx-tournament-badges">
                  {showSportLabel && (
                    <span className="spx-tournament-sport">{describeSport(item.sport).label}</span>
                  )}
                  <span className="spx-tournament-status" data-status={status}>
                    {tournamentStatusLabel(status)}
                  </span>
                </div>
                <span className="spx-freshness-badge">{formatFreshnessBadge(item.updatedAt)}</span>
              </div>
              <h3>{item.title}</h3>
              <p className="spx-tournament-subtitle">{item.subtitle}</p>
              <div className="spx-tournament-details">
                <span>
                  <CalendarDays size={14} aria-hidden="true" />
                  {formatTournamentDateRange(item.startDate, item.endDate)}
                </span>
                <span>
                  <MapPin size={14} aria-hidden="true" />
                  {item.location}
                </span>
              </div>
              <a className="spx-source-link" href={item.href} target="_blank" rel="noopener noreferrer">
                {item.source} <ExternalLink size={15} aria-hidden="true" />
              </a>
            </article>
          )
        })}
      </div>
    </>
  )
}

function TournamentsView({ sport, city, shared }: { sport: SportId | null; city: City; shared: boolean }) {
  const [showDemo, setShowDemo] = useState(false)
  const demoSport = isFeaturedSport(sport) ? sport : null
  const canShowDemo = !shared && (!sport || demoSport !== null)
  return (
    <>
      {canShowDemo && showDemo
        ? <Events sport={demoSport} city={city} />
        : <OfficialTournaments sport={sport} />}
      {canShowDemo && (
        <div className="spx-demo-booking-switch">
          <button
            className="spx-compact"
            type="button"
            onClick={() => {
              setShowDemo(!showDemo)
              window.scrollTo(0, 0)
            }}
          >
            {showDemo ? 'Offizielle Turniere anzeigen' : 'Turnier-Demo ansehen'}
          </button>
        </div>
      )}
    </>
  )
}

export function Discover({ sport, city, section, onSection, onMessage, onInvite, initialPlaceFilter, shared = false, roundsPath, restoredPlaces }: {
  sport: SportId | null
  initialPlaceFilter?: PlacesReturnFilter
  city?: string
  section: ExploreSection
  onSection: (section: ExploreSection) => void
  onMessage: (name: string) => void
  onInvite: () => void
  shared?: boolean
  roundsPath?: string
  restoredPlaces?: PlacesView
}) {
  const initialCity = supportedCity(city)
  const featuredSport = isFeaturedSport(sport) ? sport : null
  const unsupportedCatalog = sport && !featuredSport
  const presentation = sport ? getSportPresentation(sport) : null
  return <section className="spx" aria-label="Entdecken">
    {shared && <h1 className="sr-only desktop-page-heading">Entdecken</h1>}
    <div className="spx-section-nav" role="group" aria-label="Entdecken-Bereich">
      {sections.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={id === section}
        onClick={() => onSection(id)}><Icon size={17} /><span>{id === 'bookings' && unsupportedCatalog
          ? presentation?.online ? 'Online spielen' : presentation?.place ?? label
          : label}</span></button>)}
    </div>
    <div className="spx-section-content">
      {section === 'bookings' && (shared && presentation?.online
        ? <section className="spx-online-entry">
          <h2>Online spielen</h2>
          <p>Verabrede dich im Feed und gib an, auf welcher Plattform und wann ihr euch trefft.</p>
          <button type="button" className="btn primary" onClick={onInvite}>{presentation.invite}</button>
        </section>
        : <Places sport={sport} initialCity={initialCity} initialFilter={initialPlaceFilter} shared={shared} roundsPath={roundsPath} restoredView={restoredPlaces} />)}
      {section === 'market' && (unsupportedCatalog
        ? <div className="spx-empty"><ShoppingBag size={23} /> Für {describeSport(sport).label} ist noch keine Ausrüstung hinterlegt.</div>
        : <Market sport={featuredSport} city={initialCity} onMessage={onMessage} shared={shared} />)}
      {section === 'events' && <TournamentsView sport={sport} city={initialCity} shared={shared} />}
      {section === 'rankings' && <OfficialRankings sport={sport} />}
    </div>
  </section>
}
