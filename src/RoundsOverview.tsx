import { CalendarDays, Check, ChevronRight, Clock3, Plus } from 'lucide-react'
import { groupHref, roundHref, shortDate, timeLabel, useResource, withRoundsReturn, type Dashboard } from '../pilot/src/data'
import { describeSport, isFeaturedSport, type Sport } from './sports'
import './rounds-overview.css'

const roundTime = (startsAt: string) => `${shortDate(startsAt)} · ${timeLabel(startsAt)}`

const requestStatus = {
  pending: { label: 'Anfrage offen', tone: 'waiting' },
  accepted: { label: 'Du bist dabei', tone: 'confirmed' },
  declined: { label: 'Abgelehnt', tone: 'neutral' },
  withdrawn: { label: 'Zurückgezogen', tone: 'neutral' },
} as const

function HostRound({ group, sport }: { group: Dashboard['groups'][number]; sport: Sport | null }) {
  const next = group.nextRound
  const href = withRoundsReturn(next ? roundHref(next.id) : groupHref(group.id), sport)
  return <li><a className="rounds-overview-row" href={href}>
    <span className="rounds-overview-row-copy">
      <strong>{group.title}</strong>
      <span>{describeSport(group.sport).label} · {next ? roundTime(next.startsAt) : 'Kein nächster Termin geplant'}</span>
      {next && <span>{next.venue}</span>}
      {next && <span className="rounds-overview-statuses">
        {next.pendingCount > 0 && <span className="rounds-overview-status" data-tone="waiting">
          <Clock3 size={14} aria-hidden="true" />
          {next.pendingCount === 1 ? '1 offene Anfrage' : `${next.pendingCount} offene Anfragen`}
        </span>}
        <span className="rounds-overview-count">{next.confirmedCount} von {next.capacity} {next.capacity === 1 ? 'Platz' : 'Plätzen'} bestätigt</span>
      </span>}
    </span>
    <ChevronRight size={17} aria-hidden="true" />
  </a></li>
}

function GuestRound({ request, sport, now }: { request: Dashboard['requests'][number]; sport: Sport | null; now: number }) {
  const status = request.roundState === 'cancelled' ? { label: 'Runde abgesagt', tone: 'cancelled' }
    : Date.parse(request.startsAt) <= now ? { label: 'Termin vergangen', tone: 'neutral' }
    : requestStatus[request.status]
  return <li><a className="rounds-overview-row" href={withRoundsReturn(roundHref(request.roundId), sport)}>
    <span className="rounds-overview-row-copy">
      <strong>{request.groupTitle}</strong>
      <span>{describeSport(request.sport).label} · {roundTime(request.startsAt)}</span>
      <span>{request.venue}</span>
      <span className="rounds-overview-status" data-tone={status.tone}>
        {status.tone === 'confirmed' && <Check size={14} aria-hidden="true" />}
        {status.tone === 'waiting' && <Clock3 size={14} aria-hidden="true" />}
        {status.label}
      </span>
    </span>
    <ChevronRight size={17} aria-hidden="true" />
  </a></li>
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
      const aDate = Date.parse(a.startsAt)
      const bDate = Date.parse(b.startsAt)
      const aUpcoming = a.roundState === 'scheduled' && aDate > now
      const bUpcoming = b.roundState === 'scheduled' && bDate > now
      if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1
      return aUpcoming ? aDate - bDate : bDate - aDate
    })

  if (loading) return <p className="rounds-overview-message" role="status">Runden werden geladen …</p>
  const isEmpty = !groups.length && !requests.length
  return <>
    {error && <div className="rounds-overview-message" role="alert">
      <p>{error}</p><button className="btn plain compact" type="button" onClick={() => void refresh()}>Erneut versuchen</button>
    </div>}
    {data && (isEmpty ? <section className="rounds-overview-section" aria-labelledby="rounds-empty">
      <h2 id="rounds-empty">{sport ? 'Noch keine Runden in dieser Sportart' : 'Noch keine Runden'}</h2>
      <p className="rounds-overview-message">Erstelle eine Runde oder öffne einen Einladungslink. Nutze für Rückmeldungen denselben Browser, in dem du die Runde erstellt oder deinen Platz angefragt hast.</p>
    </section> : <div className="rounds-overview-split">
      <section className="rounds-overview-section" aria-labelledby="rounds-organizing">
        <h2 id="rounds-organizing">Ich organisiere</h2>
        {groups.length ? <ul>{groups.map(group => <HostRound key={group.id} group={group} sport={sport} />)}</ul>
          : <p className="rounds-overview-message">Du hast hier noch keine Runde erstellt.</p>}
      </section>
      <section className="rounds-overview-section" aria-labelledby="rounds-requests">
        <h2 id="rounds-requests">Meine Anfragen</h2>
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
  const supported = !sport || isFeaturedSport(sport)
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
