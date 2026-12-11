import { useCallback, useEffect, useRef, useState } from 'react'

export type Sport = 'tennis' | 'bjj' | 'fussball' | 'laufen' | 'basketball'
export type Group = { id: string; title: string; hostName: string; sport: Sport }
export type Round = {
  id: string
  groupId: string
  startsAt: string
  durationMinutes: number
  venue: string
  address: string
  level: string
  capacity: number
  costCents: number
  openSpots: number
  state: 'scheduled' | 'cancelled'
}
export type Participation = { id: string; name: string; status: 'pending' | 'accepted' | 'declined' | 'withdrawn' }
export type RoundView = {
  group: Group
  round: Round
  isHost: boolean
  myRequest: Participation | null
  requests: Participation[]
  nextRound: Round | null
  feedPostId?: string | null
}
export type GroupView = { group: Group; isHost: boolean; rounds: Round[] }
export type Dashboard = {
  groups: Array<Group & { nextRound: (Round & { pendingCount: number; confirmedCount: number }) | null }>
  requests: Array<Participation & {
    roundId: string
    groupTitle: string
    startsAt: string
    roundState: Round['state']
    sport: Sport
    venue: string
  }>
}

export const sportName: Record<Sport, string> = {
  tennis: 'Tennis',
  bjj: 'Brazilian Jiu-Jitsu',
  fussball: 'Fußball',
  laufen: 'Laufen',
  basketball: 'Basketball',
}

export const defaultRoundTitle: Record<Sport, string> = {
  tennis: 'Tennisrunde',
  bjj: 'BJJ-Runde',
  fussball: 'Fußballrunde',
  laufen: 'Laufrunde',
  basketball: 'Basketballrunde',
}

export const sportVenuePlaceholder: Record<Sport, string> = {
  tennis: 'Name des Vereins oder Tennisplatzes',
  bjj: 'Name des Gyms oder Dojos',
  fussball: 'Name des Sportplatzes oder Vereins',
  laufen: 'Park, Laufbahn oder Treffpunkt',
  basketball: 'Name des Courts oder Vereins',
}

export const sportLevelLabel: Record<Sport, string> = {
  tennis: 'Spielniveau',
  bjj: 'Gürtel oder Niveau',
  fussball: 'Spielniveau',
  laufen: 'Tempo oder Niveau',
  basketball: 'Spielniveau',
}

export const sportLevelPlaceholder: Record<Sport, string> = {
  tennis: 'z. B. Anfänger oder LK 18–23',
  bjj: 'z. B. Weiß- und Blaugurt',
  fussball: 'z. B. Freizeitkick oder Verein',
  laufen: 'z. B. 5:30–6:00 min/km, locker',
  basketball: 'z. B. 3x3 Freizeit oder Liga',
}
export const requestLabel: Record<Participation['status'], string> = {
  pending: 'Anfrage offen', accepted: 'Dabei', declined: 'Abgelehnt', withdrawn: 'Zurückgezogen',
}

export class RequestError extends Error {
  constructor(message: string, public readonly status: number) { super(message) }
}

export async function api<T>(path: string, options: { method?: string; data?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const { method = 'GET', data, signal } = options
  const response = await fetch('/api' + path, {
    method,
    headers: data === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
    credentials: 'same-origin',
    referrerPolicy: 'same-origin',
    cache: 'no-store',
    signal,
  })
  const json = await response.json().catch(() => undefined)
  if (!response.ok || json === undefined) {
    throw new RequestError(json?.error || 'Sporty konnte gerade keine Daten laden. Bitte versuche es erneut.', response.status)
  }
  return json as T
}

export function errorMessage(error: unknown) {
  return error instanceof TypeError ? 'Die Verbindung ist gerade unterbrochen. Versuche es gleich erneut.'
    : error instanceof Error ? error.message : 'Etwas ist schiefgelaufen. Bitte versuche es erneut.'
}

export function useResource<T>(path: string, interval = 0) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const active = useRef<AbortController | null>(null)

  const refresh = useCallback(async (supersede = true) => {
    if (active.current && !supersede) return
    active.current?.abort()
    const request = new AbortController()
    active.current = request
    try {
      const result = await api<T>(path, { signal: request.signal })
      if (!request.signal.aborted) {
        setData(result)
        setError('')
      }
    } catch (reason) {
      if (!request.signal.aborted) setError(errorMessage(reason))
    } finally {
      if (!request.signal.aborted) setLoading(false)
      if (active.current === request) active.current = null
    }
  }, [path])

  useEffect(() => {
    const updateIfVisible = () => { if (!document.hidden) void refresh(false) }
    void refresh()
    const timer = interval ? window.setInterval(updateIfVisible, interval) : undefined
    document.addEventListener('visibilitychange', updateIfVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', updateIfVisible)
      active.current?.abort()
    }
  }, [refresh, interval])

  return { data, error, loading, refresh }
}

const berlinZone = 'Europe/Berlin'
const longDate = new Intl.DateTimeFormat('de-DE', {
  timeZone: berlinZone, weekday: 'long', day: 'numeric', month: 'long',
})
const scheduleDay = new Intl.DateTimeFormat('de-DE', { timeZone: berlinZone, day: 'numeric', month: 'short' })
const scheduleTime = new Intl.DateTimeFormat('de-DE', { timeZone: berlinZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const numericLocal = new Intl.DateTimeFormat('en-CA', {
  timeZone: berlinZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const euros = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })

export const dateLabel = (iso: string) => longDate.format(new Date(iso))
export const shortDate = (iso: string) => scheduleDay.format(new Date(iso))
export const timeLabel = (iso: string) => scheduleTime.format(new Date(iso)) + ' Uhr'
export const costLabel = (cents: number) => cents === 0 ? 'Kostenlos' : euros.format(cents / 100)

export function berlinInput(date: Date) {
  const parts = Object.fromEntries(numericLocal.formatToParts(date).map(({ type, value }) => [type, value]))
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

export function parseBerlinInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error('Wähle Datum und Startzeit.')
  const utc = Date.parse(value + ':00Z')
  if (Number.isFinite(utc)) {
    for (const offset of [2, 1]) {
      const candidate = new Date(utc - offset * 3_600_000)
      if (berlinInput(candidate) === value) return candidate.toISOString()
    }
  }
  throw new Error('Diese Uhrzeit gibt es wegen der Zeitumstellung nicht. Wähle eine andere Startzeit.')
}

export const roundHref = (id: string) => '/r/' + encodeURIComponent(id)
export const groupHref = (id: string) => '/g/' + encodeURIComponent(id)
export const roundsOverviewHash = '#runden'

export function withRoundsReturn(href: string, sport: string | null) {
  const url = new URL(href, window.location.origin)
  url.searchParams.set('von', 'runden')
  if (sport) url.searchParams.set('rundensport', sport)
  return url.pathname + url.search + url.hash
}

export const isUpcoming = (round: Round) => round.state === 'scheduled' && Date.parse(round.startsAt) > Date.now()

const calendarDate = (date: Date) => date.toISOString().replaceAll(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
const encodeIcs = (value: string) => value.replaceAll('\\', '\\\\').replaceAll(/[\r\n]+/g, '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;')

function calendarFields(group: Group, round: Round) {
  const start = new Date(round.startsAt)
  const end = new Date(start.getTime() + round.durationMinutes * 60_000)
  const room = new URL(roundHref(round.id), window.location.origin).href
  return { from: calendarDate(start), to: calendarDate(end), title: group.title, place: `${round.venue}, ${round.address}`, room }
}

export function googleCalendar(group: Group, round: Round) {
  const { from, to, title, place, room } = calendarFields(group, round)
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
    action: 'TEMPLATE', text: title, dates: from + '/' + to, location: place, details: room, ctz: berlinZone,
  }).toString()
}

export function downloadCalendar(group: Group, round: Round) {
  const { from, to, title, place, room } = calendarFields(group, round)
  const calendar = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sporty//Mitspielen//DE', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:' + round.id + '@' + window.location.hostname,
    'DTSTAMP:' + calendarDate(new Date()), 'DTSTART:' + from, 'DTEND:' + to,
    'SUMMARY:' + encodeIcs(title), 'LOCATION:' + encodeIcs(place), 'URL:' + room,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n')
  const file = URL.createObjectURL(new Blob([calendar], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = file
  link.download = 'sporty-runde.ics'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(file), 1000)
}
