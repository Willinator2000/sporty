import { useEffect, useRef, type FormEvent, type ReactNode } from 'react'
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

function playConfirmation(element: HTMLElement | null, frames: Keyframe[]) {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    element?.animate?.(frames, { duration: 220, easing: 'cubic-bezier(.2, .8, .2, 1)' })
  }
}

function HostParticipation({
  round, requests, busy, error, onDecision, invite,
}: Pick<RoundView, 'round' | 'requests'> & Pick<Props, 'busy' | 'error' | 'onDecision' | 'invite'>) {
  const upcoming = isUpcoming(round)
  const accepted = requests.filter(request => request.status === 'accepted')
  const pending = requests.filter(request => request.status === 'pending')
  const closed = requests.filter(request => request.status === 'declined' || request.status === 'withdrawn')
  const cancelled = round.state === 'cancelled'
  const confirmed = `${accepted.length} von ${round.capacity} ${round.capacity === 1 ? 'Platz' : 'Plätzen'} bestätigt`
  const capacityFilled = accepted.length / Math.max(1, round.capacity)
  const capacityBar = useRef<HTMLSpanElement>(null)
  const localConfirmation = useRef<{ id: string; previousFill: number }>(null)

  useEffect(() => {
    if (busy || !localConfirmation.current) return
    const { id, previousFill } = localConfirmation.current
    localConfirmation.current = null
    if (!error && requests.some(request => request.id === id && request.status === 'accepted')) {
      playConfirmation(capacityBar.current, [
        { transform: `scaleX(${previousFill})` }, { transform: `scaleX(${capacityFilled})` },
      ])
    }
  }, [busy, error, capacityFilled, requests])

  function confirm(requestId: string) {
    localConfirmation.current = { id: requestId, previousFill: capacityFilled }
    onDecision(requestId, 'accept')
  }

  return <>
    <div className={`participation-summary${cancelled ? ' is-negative' : ''}`} role="status" aria-atomic="true">
      <span className="participation-mark" aria-hidden="true"><Users size={20} /></span>
      <p>
        <strong>{upcoming ? confirmed : cancelled ? 'Runde abgesagt' : 'Termin vergangen'}</strong>
        <span>{upcoming ? (round.openSpots === 0 ? 'Ausgebucht' : round.openSpots === 1 ? '1 Platz frei' : `${round.openSpots} Plätze frei`) : confirmed}</span>
      </p>
      {upcoming && <div className="participation-meter" aria-hidden="true">
        <span ref={capacityBar} style={{ transform: `scaleX(${capacityFilled})` }} />
      </div>}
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
              <button className="button primary small" disabled={busy || round.openSpots === 0} type="button" onClick={() => confirm(request.id)}>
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
  pending: { icon: Clock3, tone: 'waiting', title: 'Anfrage offen', copy: 'Prüfe die Antwort später im selben Browser.' },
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

const joinActionStates = {
  pending: {
    icon: Clock3,
    tone: 'waiting',
    label: 'Anfrage abgeschickt · Wartet auf Zusage',
  },
  accepted: {
    icon: CircleCheck,
    tone: 'positive',
    label: 'Platz bestätigt',
  },
} as const

function GuestParticipation({
  round, myRequest, busy, error, onRequest, onDecision, children,
}: Pick<RoundView, 'round' | 'myRequest'> & Pick<Props, 'busy' | 'error' | 'onRequest' | 'onDecision' | 'children'>) {
  const upcoming = isUpcoming(round)
  const canRequest = upcoming && round.openSpots > 0 && (!myRequest || myRequest.status === 'withdrawn')
  const joinState = upcoming && myRequest && (myRequest.status === 'pending' || myRequest.status === 'accepted')
    ? joinActionStates[myRequest.status]
    : null
  const status = getGuestState(round, myRequest, upcoming)
  const summaryCopy = joinState && myRequest
    ? myRequest.status === 'pending'
      ? `Als ${myRequest.name} angefragt · Prüfe die Antwort später im selben Browser.`
      : `Als ${myRequest.name} angemeldet.`
    : status.copy
  const StatusIcon = status.icon
  const JoinStateIcon = joinState?.icon
  const mark = useRef<HTMLSpanElement>(null)
  const actionState = useRef<HTMLDivElement>(null)
  const requestedLocally = useRef(false)

  useEffect(() => {
    if (busy || !requestedLocally.current) return
    requestedLocally.current = false
    if (!error && (status.tone === 'waiting' || status.tone === 'positive')) {
      playConfirmation(mark.current, [
        { transform: 'translateY(3px) scale(.94)', opacity: .7 }, { transform: 'none', opacity: 1 },
      ])
      playConfirmation(actionState.current, [
        { transform: 'translateY(3px) scale(.98)', opacity: .78 }, { transform: 'none', opacity: 1 },
      ])
    }
  }, [busy, error, status.tone])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
    requestedLocally.current = true
    onRequest(name)
  }

  return <>
    <div className={`participation-summary participation-summary--guest is-${status.tone}`} role="status" aria-atomic="true">
      <span ref={mark} className="participation-mark" aria-hidden="true"><StatusIcon size={22} /></span>
      <p><strong>{status.title}</strong>{summaryCopy && <span>{summaryCopy}</span>}</p>
    </div>
    {canRequest && <form className="guest-form" onSubmit={submit}>
      <label>Dein Anzeigename<input name="name" minLength={2} maxLength={40} autoComplete="nickname" enterKeyHint="send" required defaultValue={myRequest?.name} /></label>
      <button type="submit" className="button primary participation-join-button" disabled={busy} aria-busy={busy || undefined}>
        {busy ? <><Clock3 size={18} aria-hidden="true" /> Anfrage wird gesendet …</>
          : <><UserRoundPlus size={18} aria-hidden="true" /> Platz anfragen</>}
      </button>
      <p className="fine-print">Der Gastgeber sieht deinen Namen. Öffne diesen Link später im selben Browser, um die Antwort zu sehen.</p>
    </form>}
    {joinState && JoinStateIcon && <div ref={actionState} className={`participation-join-state is-${joinState.tone}`}>
      <JoinStateIcon size={18} aria-hidden="true" />
      <span>{joinState.label}</span>
    </div>}
    {children}
    {upcoming && myRequest && (myRequest.status === 'pending' || myRequest.status === 'accepted') && <button className="text-button" type="button" disabled={busy} onClick={() => onDecision(myRequest.id, 'withdraw')}>Teilnahme zurückziehen</button>}
  </>
}

export function ParticipationPanel({ data, busy, error, onRequest, onDecision, invite, children }: Props) {
  const { isHost, round, requests, myRequest } = data
  const panel = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const actionOrigin = useRef<HTMLElement>(null)

  function rememberKeyboardFocus() {
    const active = document.activeElement
    if (active instanceof HTMLElement && panel.current?.contains(active) && active.matches(':focus-visible')) {
      actionOrigin.current = active
    }
  }

  useEffect(() => {
    if (busy || !actionOrigin.current) return
    const origin = actionOrigin.current
    actionOrigin.current = null
    if (document.activeElement !== document.body) return

    if (origin.isConnected) origin.focus({ preventScroll: true })
    else heading.current?.focus()
  }, [busy, data])

  function requestPlace(name: string) {
    rememberKeyboardFocus()
    onRequest(name)
  }

  function decide(requestId: string, decision: Decision) {
    rememberKeyboardFocus()
    onDecision(requestId, decision)
  }

  return <section ref={panel} className="card participation" aria-labelledby="participation-heading">
    <h2 ref={heading} id="participation-heading" tabIndex={-1}>{isHost ? 'Teilnehmende' : 'Deine Teilnahme'}</h2>
    {error && <p className="alert" role="alert">{error}</p>}
    {isHost ? <>
      <HostParticipation round={round} requests={requests} busy={busy} error={error} onDecision={decide} invite={invite} />
      {children}
    </> : <GuestParticipation round={round} myRequest={myRequest} busy={busy} error={error} onRequest={requestPlace} onDecision={decide}>
      {children}
    </GuestParticipation>}
  </section>
}
