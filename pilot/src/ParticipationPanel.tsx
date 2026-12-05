import type { FormEvent, ReactNode } from 'react'
import { CalendarDays, Check, CircleCheck, CircleX, Clock3, UserRoundPlus, Users } from 'lucide-react'
import { isUpcoming, requestLabel, type Participation, type RoundView } from './data'
import './participation.css'

type Decision = 'accept' | 'decline' | 'withdraw'

type Props = {
  data: RoundView
  busy: boolean
  error: string
  onRequest: (name: string) => void
  onDecision: (requestId: string, decision: Decision) => void
  invite?: ReactNode
  children?: ReactNode
}

function HostParticipation({
  round, requests, busy, onDecision, invite,
}: Pick<RoundView, 'round' | 'requests'> & Pick<Props, 'busy' | 'onDecision' | 'invite'>) {
  const upcoming = isUpcoming(round)
  const accepted = requests.filter(request => request.status === 'accepted')
  const pending = requests.filter(request => request.status === 'pending')
  const closed = requests.filter(request => request.status === 'declined' || request.status === 'withdrawn')
  const cancelled = round.state === 'cancelled'
  const confirmed = `${accepted.length} von ${round.capacity} ${round.capacity === 1 ? 'Platz' : 'Plätzen'} bestätigt`

  return <>
    <div className={`participation-summary${cancelled ? ' is-negative' : ''}`} role="status">
      <Users size={20} aria-hidden="true" />
      <p>
        <strong>{upcoming ? confirmed : cancelled ? 'Runde abgesagt' : 'Termin vergangen'}</strong>
        <span>{upcoming ? (round.openSpots === 0 ? 'Ausgebucht' : round.openSpots === 1 ? '1 Platz frei' : `${round.openSpots} Plätze frei`) : confirmed}</span>
      </p>
    </div>
    {invite}

    <section className="participation-group" aria-labelledby="participation-accepted">
      <h3 id="participation-accepted">{upcoming ? 'Dabei' : 'Hatten zugesagt'}</h3>
      {accepted.length === 0 ? <p className="fine-print">{upcoming ? 'Noch keine Zusagen.' : 'Keine Zusagen.'}</p> :
        <ul className="participation-list">
          {accepted.map(request => <li className="participation-person is-confirmed" key={request.id}>
            <CircleCheck size={18} aria-hidden="true" />
            <strong>{request.name}</strong>
          </li>)}
        </ul>
      }
    </section>

    <section className="participation-group" aria-labelledby="participation-pending">
      <h3 id="participation-pending">{upcoming ? 'Offene Anfragen' : 'Unbeantwortete Anfragen'} {pending.length > 0 && <span className="participation-count">{pending.length}</span>}</h3>
      {pending.length === 0 ? <p className="fine-print">Keine offenen Anfragen.</p> :
        <ul className="participation-list">
          {pending.map(request => <li className="participation-person" key={request.id}>
            <Clock3 size={18} aria-hidden="true" />
            <strong>{request.name}</strong>
            {upcoming && <div className="row-actions">
              <button className="button primary small" disabled={busy || round.openSpots === 0} type="button" onClick={() => onDecision(request.id, 'accept')}>
                <Check size={16} aria-hidden="true" /> Zusagen
              </button>
              <button className="button secondary small" disabled={busy} type="button" onClick={() => onDecision(request.id, 'decline')}>Ablehnen</button>
            </div>}
          </li>)}
        </ul>
      }
    </section>

    {closed.length > 0 && <details className="participation-history">
      <summary>Abgelehnt und zurückgezogen ({closed.length})</summary>
      <ul className="participation-list">
        {closed.map(request => <li className="participation-closed-person" key={request.id}>
          <strong>{request.name}</strong>
          <span className="fine-print">{requestLabel[request.status]}</span>
        </li>)}
      </ul>
    </details>}
  </>
}

const requestStates = {
  pending: { icon: Clock3, tone: 'waiting', title: 'Anfrage offen', copy: 'Die Bestätigung steht aus. Öffne diesen Link später im selben Browser.' },
  accepted: { icon: CircleCheck, tone: 'positive', title: 'Du bist dabei', copy: 'Dein Platz ist bestätigt.' },
  declined: { icon: CircleX, tone: 'negative', title: 'Anfrage abgelehnt', copy: 'Der Gastgeber hat deine Anfrage abgelehnt.' },
  withdrawn: { icon: Users, tone: 'neutral', title: 'Teilnahme zurückgezogen', copy: '' },
} satisfies Record<Participation['status'], { icon: typeof Users; tone: string; title: string; copy: string }>

function getGuestState(round: RoundView['round'], request: Participation | null, upcoming: boolean) {
  if (round.state === 'cancelled') return { icon: CircleX, tone: 'negative', title: 'Runde abgesagt', copy: 'Der Gastgeber hat den Termin abgesagt.' }
  if (!upcoming) return { icon: CalendarDays, tone: 'neutral', title: 'Termin vergangen', copy: request?.status === 'accepted' ? 'Dein Platz war bestätigt.' : '' }
  if (request) return requestStates[request.status]
  if (round.openSpots === 0) return { icon: Users, tone: 'neutral', title: 'Runde voll', copy: 'Alle Plätze sind vergeben.' }
  return { icon: UserRoundPlus, tone: 'neutral', title: round.openSpots === 1 ? '1 Platz frei' : `${round.openSpots} Plätze frei`, copy: 'Der Gastgeber entscheidet über deine Anfrage.' }
}

function GuestParticipation({
  round, myRequest, busy, onRequest, onDecision, children,
}: Pick<RoundView, 'round' | 'myRequest'> & Pick<Props, 'busy' | 'onRequest' | 'onDecision' | 'children'>) {
  const upcoming = isUpcoming(round)
  const canRequest = upcoming && round.openSpots > 0 && (!myRequest || myRequest.status === 'withdrawn')
  const status = getGuestState(round, myRequest, upcoming)
  const StatusIcon = status.icon

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
    onRequest(name)
  }

  return <>
    <div className={`participation-summary is-${status.tone}`} role="status">
      <StatusIcon size={23} aria-hidden="true" />
      <p><strong>{status.title}</strong>{status.copy && <span>{status.copy}</span>}</p>
    </div>
    {canRequest && <form className="guest-form" onSubmit={submit}>
      <label>Dein Anzeigename<input name="name" minLength={2} maxLength={40} autoComplete="nickname" required defaultValue={myRequest?.name} /></label>
      <button type="submit" className="button primary" disabled={busy}>{busy ? 'Wird gesendet …' : 'Platz anfragen'}</button>
      <p className="fine-print">Der Gastgeber sieht deinen Namen. Öffne diesen Link später im selben Browser, um die Antwort zu sehen.</p>
    </form>}
    {children}
    {upcoming && myRequest && (myRequest.status === 'pending' || myRequest.status === 'accepted') && <button className="text-button" type="button" disabled={busy} onClick={() => onDecision(myRequest.id, 'withdraw')}>Teilnahme zurückziehen</button>}
  </>
}

export function ParticipationPanel({ data, busy, error, onRequest, onDecision, invite, children }: Props) {
  const { isHost, round, requests, myRequest } = data
  return <section className="card participation" aria-labelledby="participation-heading">
    <h2 id="participation-heading">{isHost ? 'Teilnehmende' : 'Deine Teilnahme'}</h2>
    {error && <p className="alert" role="alert">{error}</p>}
    {isHost ? <>
      <HostParticipation round={round} requests={requests} busy={busy} onDecision={onDecision} invite={invite} />
      {children}
    </> : <GuestParticipation round={round} myRequest={myRequest} busy={busy} onRequest={onRequest} onDecision={onDecision}>
      {children}
    </GuestParticipation>}
  </section>
}
