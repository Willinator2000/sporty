import { CalendarDays, ChevronRight, CircleCheck, CircleX, Clock3, Plus, Users } from 'lucide-react'
import { groupHref, roundHref, shortDate, timeLabel, useResource, withRoundsReturn, type Dashboard } from '../pilot/src/data'
import { describeSport, isCoreRoundSport, type Sport } from './sports'
import './rounds-overview.css'

type StatusTone = 'waiting' | 'confirmed' | 'cancelled' | 'neutral'

type StatusBadge = {
  label: string
  hint?: string
  tone: StatusTone
  icon: typeof Clock3
  muted?: boolean
}

const roundTime = (startsAt: string) => `${shortDate(startsAt)} · ${timeLabel(startsAt)}`

const requestStatus = {
  pending: { label: 'Anfrage offen', hint: 'Wartet auf Zusage', tone: 'waiting', icon: Clock3, muted: false },
  accepted: { label: 'Du bist dabei', hint: 'Platz bestätigt', tone: 'confirmed', icon: CircleCheck, muted: false },
  declined: { label: 'Abgelehnt', hint: 'Kein Platz vergeben', tone: 'neutral', icon: CircleX, muted: true },
  withdrawn: { label: 'Zurückgezogen', tone: 'neutral', icon: Users, muted: true },
} as const satisfies Record<Dashboard['requests'][number]['status'], StatusBadge>

const isUpcomingRequest = (request: Dashboard['requests'][number], now: number) =>
  request.roundState === 'scheduled' && Date.parse(request.startsAt) > now

const isActiveRequest = (request: Dashboard['requests'][number], now: number) =>
  isUpcomingRequest(request, now) && (request.status === 'pending' || request.status === 'accepted')

function RoundRow({
  href,
  status,
  title,
  sportLabel,
  startsAt,
  venue,
  footer,
}: {
  href: string
  status: StatusBadge
  title: string
  sportLabel: string
  startsAt?: string
  venue?: string
  footer?: string
}) {
  const StatusIcon = status.icon
  return <li><a className="rounds-overview-row" data-tone={status.tone} data-muted={status.muted || undefined} href={href}>
    <span className="rounds-overview-row-copy">
      <span className="rounds-overview-status-row">
        <span className="rounds-overview-status" data-tone={status.tone}>
          <StatusIcon size={14} aria-hidden="true" />
          {status.label}
        </span>
        {status.hint && <span className="rounds-overview-hint"><span className="sr-only">, </span>{status.hint}</span>}
      </span>
      <strong className="rounds-overview-title">{title}</strong>
      <span className="rounds-overview-meta">
        {sportLabel}
        {startsAt && <> · <time dateTime={startsAt}>{roundTime(startsAt)}</time></>}
      </span>
      {venue && <span className="rounds-overview-meta">{venue}</span>}
      {footer && <span className="rounds-overview-count">{footer}</span>}
    </span>
    <ChevronRight size={18} aria-hidden="true" />
  </a></li>
}

function getHostStatus(next: Dashboard['groups'][number]['nextRound']): StatusBadge {
  if (!next) return { label: 'Kein Termin geplant', hint: 'Termin planen', tone: 'neutral', icon: CalendarDays }
  if (next.pendingCount > 0) {
    return {
      label: next.pendingCount === 1 ? '1 offene Anfrage' : `${next.pendingCount} offene Anfragen`,
      hint: 'Antwort nötig',
      tone: 'waiting',
      icon: Clock3,
    }
  }
  if (next.openSpots === 0) return { label: 'Ausgebucht', hint: 'Keine offenen Anfragen', tone: 'confirmed', icon: CircleCheck }
  return {
    label: next.openSpots === 1 ? '1 Platz frei' : `${next.openSpots} Plätze frei`,
    hint: 'Keine offenen Anfragen',
    tone: 'neutral',
    icon: Users,
  }
}

function HostRound({ group, sport }: { group: Dashboard['groups'][number]; sport: Sport | null }) {
  const next = group.nextRound
  const href = withRoundsReturn(next ? roundHref(next.id) : groupHref(group.id), sport)
  const confirmed = next ? `${next.confirmedCount} von ${next.capacity} ${next.capacity === 1 ? 'Platz' : 'Plätzen'} bestätigt` : undefined
  const footer = next && next.pendingCount > 0 && next.openSpots === 0 ? `${confirmed} · Ausgebucht` : confirmed
  return <RoundRow
    href={href}
    status={getHostStatus(next)}
    title={group.title}
    sportLabel={describeSport(group.sport).label}
    startsAt={next?.startsAt}
    venue={next?.venue}
    footer={footer}
  />
}

function GuestRound({ request, sport, now }: { request: Dashboard['requests'][number]; sport: Sport | null; now: number }) {
  const status: StatusBadge = request.roundState === 'cancelled'
    ? { label: 'Runde abgesagt', hint: 'Findet nicht statt', tone: 'cancelled', icon: CircleX, muted: true }
    : Date.parse(request.startsAt) <= now
      ? { label: 'Termin vergangen', hint: request.status === 'accepted' ? 'Platz war bestätigt' : undefined, tone: 'neutral', icon: CalendarDays, muted: true }
      : requestStatus[request.status]
  return <RoundRow
    href={withRoundsReturn(roundHref(request.roundId), sport)}
    status={status}
    title={request.groupTitle}
    sportLabel={describeSport(request.sport).label}
    startsAt={request.startsAt}
    venue={request.venue}
  />
}

function PersonalRounds({ sport }: { sport: Sport | null }) {
  const { data, error, loading, refresh } = useResource<Dashboard>('/me', 10_000)
  const now = Date.now()
  const groups = (data?.groups ?? []).filter(group => !sport || group.sport === sport)
    .sort((a, b) => {
      const requestOrder = Number(Boolean(b.nextRound?.pendingCount)) - Number(Boolean(a.nextRound?.pendingCount))
      if (requestOrder) return requestOrder
      if (!a.nextRound || !b.nextRound) return Number(Boolean(b.nextRound)) - Number(Boolean(a.nextRound))
      return Date.parse(a.nextRound.startsAt) - Date.parse(b.nextRound.startsAt)
    })
  const requests = (data?.requests ?? []).filter(request => !sport || request.sport === sport)
    .sort((a, b) => {
      const aActive = isActiveRequest(a, now)
      const bActive = isActiveRequest(b, now)
      if (aActive !== bActive) return aActive ? -1 : 1
      const aUpcoming = isUpcomingRequest(a, now)
      const bUpcoming = isUpcomingRequest(b, now)
      if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1
      const aDate = Date.parse(a.startsAt)
      const bDate = Date.parse(b.startsAt)
      return aUpcoming ? aDate - bDate : bDate - aDate
    })

  if (loading) return <p className="rounds-overview-message" role="status">Runden werden geladen …</p>
  const isEmpty = !groups.length && !requests.length
  const pendingHostRequests = groups.reduce((total, group) => total + (group.nextRound?.pendingCount ?? 0), 0)
  const confirmedGuestRequests = requests.filter(request => isUpcomingRequest(request, now) && request.status === 'accepted').length
  const pendingGuestRequests = requests.filter(request => isUpcomingRequest(request, now) && request.status === 'pending').length

  return <>
    {error && <div className="rounds-overview-message" role="alert">
      <p>{error}</p><button className="btn secondary compact" type="button" onClick={() => void refresh()}>Erneut versuchen</button>
    </div>}
    {data && (isEmpty ? <section className="rounds-overview-section rounds-overview-empty" aria-labelledby="rounds-empty">
      <h2 id="rounds-empty">{sport ? `Noch keine Runden für ${describeSport(sport).label}` : 'Noch keine Runden'}</h2>
      <p className="rounds-overview-message">Erstelle eine Runde oder öffne einen Einladungslink. Nutze für Rückmeldungen denselben Browser, in dem du die Runde erstellt oder deinen Platz angefragt hast.</p>
    </section> : <div className="rounds-overview-split">
      <section className="rounds-overview-section" aria-labelledby="rounds-organizing">
        <div className="rounds-overview-section-head">
          <h2 id="rounds-organizing">Ich organisiere</h2>
          {pendingHostRequests > 0 && <span className="rounds-overview-summary" data-tone="waiting">
            {pendingHostRequests === 1 ? '1 offene Anfrage' : `${pendingHostRequests} offene Anfragen`}
          </span>}
        </div>
        {groups.length ? <ul>{groups.map(group => <HostRound key={group.id} group={group} sport={sport} />)}</ul>
          : <p className="rounds-overview-message">Du hast hier noch keine Runde erstellt.</p>}
      </section>
      <section className="rounds-overview-section" aria-labelledby="rounds-requests">
        <div className="rounds-overview-section-head">
          <h2 id="rounds-requests">Meine Anfragen</h2>
          {(confirmedGuestRequests > 0 || pendingGuestRequests > 0) && <span className="rounds-overview-section-summary">
            {confirmedGuestRequests > 0 && <span className="rounds-overview-summary" data-tone="confirmed">{confirmedGuestRequests} bestätigt</span>}
            {pendingGuestRequests > 0 && <span className="rounds-overview-summary" data-tone="waiting">{pendingGuestRequests} offen</span>}
          </span>}
        </div>
        {requests.length ? <ul>{requests.map(request => <GuestRound key={request.id} request={request} sport={sport} now={now} />)}</ul>
          : <p className="rounds-overview-message">Deine Platzanfragen erscheinen hier.</p>}
      </section>
    </div>)}
  </>
}

export function RoundsOverview({ sport, heading = 'Runden', createHref, onInvite }: {
  sport: Sport | null
  heading?: string
  createHref: string
  onInvite: () => void
}) {
  const supported = !sport || isCoreRoundSport(sport)
  return <section className="rounds-overview" id="runden" aria-labelledby="rounds-heading">
    <header className="rounds-overview-heading">
      <div>
        <h1 id="rounds-heading">{heading}</h1>
        {sport && <p>{describeSport(sport).label}</p>}
      </div>
      {supported && <a className="btn primary compact" href={withRoundsReturn(createHref, sport)}><Plus size={17} aria-hidden="true" /> Neue Runde</a>}
    </header>
    {supported ? <PersonalRounds sport={sport} /> : <div className="rounds-overview-fallback">
      <CalendarDays size={23} aria-hidden="true" />
      <p>Für {describeSport(sport).label} kannst du eine Einladung im Sport-Feed teilen.</p>
      <button className="btn primary compact" type="button" onClick={onInvite}>Einladung im Feed erstellen</button>
    </div>}
  </section>
}
