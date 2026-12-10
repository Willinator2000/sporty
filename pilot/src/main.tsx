import { createRoot } from 'react-dom/client'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { venues, type Venue } from '../../src/discoveryData'
import { SportyMark } from '../../src/Brand'
import { readSportyTheme, watchSportyTheme } from '../../src/sportyTheme'
import { placesHash } from '../../src/placesReturn'
import {
  AlertTriangle, ArrowLeft, CalendarDays, ChevronDown, CircleCheck, CircleX, Clock3, Copy, Download, MapPin, Share2, Smartphone, Users, X,
} from 'lucide-react'
import {
  api, berlinInput, costLabel, dateLabel, downloadCalendar, errorMessage, googleCalendar,
  groupHref, isUpcoming, parseBerlinInput, requestLabel, roundHref, roundsOverviewHash, shortDate, sportName,
  timeLabel, useResource, withRoundsReturn,
  type Dashboard, type Group, type GroupView, type Participation, type Round, type RoundView, type Sport,
} from './data'
import './styles.css'
import { ParticipationPanel } from './ParticipationPanel'

const navigationParams = new URLSearchParams(location.search)
const cameFromRounds = navigationParams.get('von') === 'runden'
const roundsScope = navigationParams.get('rundensport')
const justCreatedRound = navigationParams.get('erstellt') === '1'
const returnToRounds = '/app' + (roundsScope ? '?' + new URLSearchParams({ rundensport: roundsScope }) : '') + roundsOverviewHash
const fromPlaces = navigationParams.get('quelle') === 'sportstaetten'
const returnToApp = fromPlaces ? '/app' + placesHash : cameFromRounds ? returnToRounds : '/app'
const roundContext = navigationParams.get('sport')
document.documentElement.dataset.sport = (cameFromRounds ? roundsScope : roundContext) || 'all'
watchSportyTheme(readSportyTheme())

function roundNavigation(href: string) {
  return cameFromRounds ? withRoundsReturn(href, roundsScope) : href
}

type InstallEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function InstallHelp() {
  const [standalone, setStandalone] = useState(() => matchMedia('(display-mode: standalone)').matches)
  const [request, setRequest] = useState<InstallEvent>()
  const [open, setOpen] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => {
    setOpen(false)
    trigger.current?.focus()
  }, [])

  useEffect(() => {
    const accept = (event: Event) => { event.preventDefault(); setRequest(event as InstallEvent) }
    const done = () => { setStandalone(true); setOpen(false) }
    window.addEventListener('beforeinstallprompt', accept)
    window.addEventListener('appinstalled', done)
    return () => {
      window.removeEventListener('beforeinstallprompt', accept)
      window.removeEventListener('appinstalled', done)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    panel.current?.focus()
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [open, close])

  if (standalone) return null
  return <div className="install-wrap">
    <button ref={trigger} className="install-button" type="button" aria-expanded={open} aria-controls={open ? 'install-help' : undefined}
      onClick={async () => {
        if (!request) { setOpen(!open); return }
        try {
          await request.prompt()
          if ((await request.userChoice).outcome === 'accepted') setStandalone(true)
        } catch { setOpen(true) }
        finally { setRequest(undefined) }
      }}><Smartphone size={17} aria-hidden="true" /><span>App installieren</span></button>
    {open && <div className="install-panel" id="install-help" ref={panel} tabIndex={-1}>
      <button className="icon-button install-close" type="button" aria-label="Installationshilfe schließen" onClick={close}><X size={18} /></button>
      <h2>Sporty auf deinem Handy</h2>
      <p><strong>iPhone</strong> Öffne Sporty in Safari, tippe auf Teilen und wähle „Zum Home-Bildschirm“.</p>
      <p><strong>Android</strong> Öffne das Browsermenü und wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.</p>
    </div>}
  </div>
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="site">
    <a className="skip-link" href="#hauptinhalt">Zum Inhalt</a>
    <header className="masthead">
      <div className="wrap header-inner">
        <a className="brand round-chrome" href={returnToApp} aria-label="Sporty-App"><SportyMark size={30} /><span>sporty<span className="brand-dot">.</span></span></a>
        <nav className="header-links" aria-label="Hauptnavigation">
          {(cameFromRounds || fromPlaces) ? <a className="header-dashboard round-chrome" href={returnToApp}>
            <ArrowLeft size={17} aria-hidden="true" />{fromPlaces ? 'Sportstätten' : 'Runden'}
          </a> : <><a className="header-dashboard round-chrome" href="/mitspielen#meine-runden">Meine Runden</a><InstallHelp /></>}
        </nav>
      </div>
    </header>
    <main id="hauptinhalt" className="wrap">{children}</main>
    <footer className="site-footer"><div className="wrap footer-inner"><a className="text-link" href="/app">Feed & Sportwelten</a><span><MapPin size={15} aria-hidden="true" /> Pilot in Berlin</span></div></footer>
  </div>
}

function Alert({ children }: { children: ReactNode }) {
  return <p className="alert" role="alert">{children}</p>
}

function LoadFailure({ message, retry }: { message: string; retry: () => void }) {
  return <div className="card load-card"><Alert>{message}</Alert><button className="button secondary" onClick={retry}>Erneut versuchen</button></div>
}

function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="back-link" href={href}>{children}</a>
}

function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'positive' | 'waiting' | 'negative' }) {
  return <span className={'badge ' + tone}>{children}</span>
}

function RequestBadge({ status, cancelled = false }: { status: Participation['status']; cancelled?: boolean }) {
  const tone = cancelled || status === 'declined' ? 'negative'
    : status === 'accepted' ? 'positive' : status === 'pending' ? 'waiting' : 'neutral'
  return <Badge tone={tone}>{cancelled ? 'Runde abgesagt' : requestLabel[status]}</Badge>
}

function RoundForm({ group, previous, initialSport = 'tennis', selectedVenue }: {
  group?: Group
  previous?: Round
  initialSport?: Sport
  selectedVenue?: Pick<Venue, 'name' | 'address'>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sport, setSport] = useState(group?.sport ?? initialSport)
  const [duration, setDuration] = useState(String(previous?.durationMinutes ?? 90))
  const [cost, setCost] = useState(String((previous?.costCents ?? 0) / 100))
  const title = sport === 'bjj' ? 'BJJ-Runde' : 'Tennisrunde'
  const costSummary = cost === '' ? 'Kosten offen' : costLabel(Math.round(Number(cost) * 100))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const value = (name: string) => String(form.get(name) ?? '').trim()
    setBusy(true)
    setError('')
    try {
      const round = {
        venue: value('venue'), address: value('address'), level: value('level') || 'Niveau nach Absprache',
        startsAt: parseBerlinInput(value('startsAt')), durationMinutes: Number(value('durationMinutes')),
        capacity: Number(value('capacity')), costCents: Math.round(Number(value('cost')) * 100),
      }
      const data = group ? round : { ...round, title: value('title') || title, hostName: value('hostName'), sport }
      const result = await api<{ roundId: string }>(group ? '/groups/' + encodeURIComponent(group.id) + '/rounds' : '/groups', { method: 'POST', data })
      const href = roundHref(result.roundId) + '?erstellt=1'
      window.location.assign(roundNavigation(href))
    } catch (reason) {
      setError(errorMessage(reason))
      setBusy(false)
    }
  }

  return <form className="round-form" onSubmit={submit}>
    <fieldset className="round-form-section" disabled={busy}>
      <legend>Termin und Ort</legend>
      {!group && <label>Sportart<span className="round-sport-select">
        <select name="sport" value={sport} onChange={event => setSport(event.target.value as Sport)}>
          <option value="tennis">Tennis</option><option value="bjj">Brazilian Jiu-Jitsu</option>
        </select><ChevronDown size={18} aria-hidden="true" />
      </span></label>}
      <label>Start in Berliner Zeit<input name="startsAt" type="datetime-local" required min={berlinInput(new Date())}
        max={berlinInput(new Date(Date.now() + 366 * 86_400_000))} /></label>
      <label>Sportstätte<input name="venue" type="text" required minLength={2} maxLength={120} enterKeyHint="next" placeholder={sport === 'bjj' ? 'Name des Gyms oder Dojos' : 'Name des Vereins oder Tennisplatzes'} defaultValue={previous?.venue ?? selectedVenue?.name} /></label>
      <label>Adresse der Sportstätte<input name="address" type="text" required minLength={3} maxLength={160} enterKeyHint="next" placeholder="Straße, Hausnummer, Berlin" defaultValue={previous?.address ?? selectedVenue?.address} /></label>
      {selectedVenue && <p className="fine-print">Kläre Termin, Zugang und eine nötige Buchung direkt mit der Sportstätte.</p>}
    </fieldset>
    <fieldset className="round-form-section" disabled={busy}>
      <legend>Einladung</legend>
      <div className={group ? undefined : 'form-grid round-invite-fields'}>
        {!group && <label>Dein Anzeigename<input name="hostName" type="text" required minLength={2} maxLength={40} autoComplete="nickname" enterKeyHint="next" /></label>}
        <label>Plätze für Gäste<input name="capacity" type="number" inputMode="numeric" min={1} max={40} step={1} enterKeyHint="done" required defaultValue={previous?.capacity ?? 2} /></label>
      </div>
    </fieldset>
    <details className="round-form-options" onInvalidCapture={event => {
      if (event.currentTarget.open) return
      event.currentTarget.open = true
      const field = event.target
      if (field instanceof HTMLInputElement && field.form?.querySelector('input:invalid, select:invalid') === field) {
        window.requestAnimationFrame(() => { field.focus(); field.reportValidity() })
      }
    }}>
      <summary>
        <span className="round-form-options-title">
          <span className="round-form-options-head">Weitere Angaben <span className="optional-tag">Optional</span></span>
          <small>{duration ? `${duration} Min.` : 'Dauer offen'} · {costSummary}</small>
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <fieldset disabled={busy} aria-label="Weitere Angaben zur Runde">
        {!group && <label>Titel der Runde<input name="title" type="text" minLength={3} maxLength={80} placeholder={title} /></label>}
        <label>Spielniveau oder Gürtel<input name="level" type="text" minLength={2} maxLength={60} placeholder={sport === 'bjj' ? 'z. B. Weiß- und Blaugurt' : 'z. B. Anfänger oder LK 18–23'} defaultValue={previous?.level} /></label>
        <div className="form-grid round-option-numbers">
          <label>Dauer in Minuten<input name="durationMinutes" type="number" inputMode="numeric" min={15} max={360} step={1} required value={duration} onChange={event => setDuration(event.target.value)} /></label>
          <label>Kosten pro Person in €<input name="cost" type="number" min={0} max={1000} step="0.01" inputMode="decimal" required value={cost} onChange={event => setCost(event.target.value)} /></label>
        </div>
      </fieldset>
    </details>
    {error && <Alert>{error}</Alert>}
    <button type="submit" className="button primary round-submit" aria-busy={busy} disabled={busy}>{busy ? 'Wird gespeichert …' : group ? 'Termin einstellen' : 'Runde erstellen'}</button>
    <p className="fine-print">Teile den Einladungslink mit deiner Gruppe. Wer den Link hat, sieht den Termin und deinen Anzeigenamen. Verwalte die Runde im selben Browser.</p>
  </form>
}

function MyRounds() {
  const { data, error, loading, refresh } = useResource<Dashboard>('/me', 15_000)
  return <section className="card dashboard" id="meine-runden" aria-labelledby="meine-runden-titel">
    <div className="section-icon"><CalendarDays size={23} aria-hidden="true" /></div>
    <h2 id="meine-runden-titel">Meine Runden</h2>
    {loading && <p className="muted" role="status">Runden werden geladen …</p>}
    {error && <><Alert>{error}</Alert><button className="button secondary" onClick={() => void refresh()}>Erneut versuchen</button></>}
    {data && !data.groups.length && !data.requests.length && <p className="muted empty-copy">Hier erscheinen deine erstellten Runden und deine Anfragen. Starte eine eigene Runde oder öffne einen Einladungslink.</p>}
    {Boolean(data?.groups.length) && <div className="dashboard-list">
      {data?.groups.map(group => <a className="list-link" key={group.id} href={roundNavigation(groupHref(group.id))}>
        <div><strong>{group.title}</strong><span>{sportName[group.sport]} · Gastgeber</span></div>
      </a>)}
    </div>}
    {Boolean(data?.requests.length) && <div className="dashboard-list">
      {data?.requests.map(request => <a className="list-link request-link" key={request.id} href={roundHref(request.roundId)}>
        <div><strong>{request.groupTitle}</strong><span>{shortDate(request.startsAt)} · {timeLabel(request.startsAt)}</span></div>
        <RequestBadge status={request.status} cancelled={request.roundState === 'cancelled'} />
      </a>)}
    </div>}
  </section>
}

function Home() {
  const requestedSport = navigationParams.get('sport')
  const initialSport = requestedSport === 'bjj' ? 'bjj' : 'tennis'
  const venueId = navigationParams.get('ort')
  const selectedVenue = requestedSport === 'tennis' || requestedSport === 'bjj'
    ? venues.find((venue) => venue.id === venueId && venue.city === 'Berlin' && venue.sports.includes(requestedSport))
    : undefined
  useEffect(() => {
    if (window.location.hash === '#meine-runden') document.getElementById('meine-runden')?.scrollIntoView()
  }, [])
  return <>
    <div className="home-grid">
      <section className="card create-card" id="runde-erstellen" aria-labelledby="runde-erstellen-titel">
        <h1 id="runde-erstellen-titel">Runde erstellen</h1>
        <p className="muted">Trag den vereinbarten Termin ein und lade deine Gruppe per Link ein.</p>
        <RoundForm initialSport={initialSport} selectedVenue={selectedVenue} />
      </section>
      <MyRounds />
    </div>
  </>
}

function RoundListItem({ round, previous = false }: { round: Round; previous?: boolean }) {
  return <a className="round-list-item" href={roundNavigation(roundHref(round.id))}>
    <span className="date-chip" aria-hidden="true"><CalendarDays size={21} /></span>
    <div className="round-list-text"><strong>{dateLabel(round.startsAt)}</strong><span>{timeLabel(round.startsAt)} · {round.venue}</span></div>
    {round.state === 'cancelled' ? <Badge tone="negative">Abgesagt</Badge>
      : previous ? <Badge>Vergangen</Badge>
      : <Badge tone={round.openSpots ? 'positive' : 'neutral'}>{round.openSpots ? `${round.openSpots} frei` : 'Voll'}</Badge>}
  </a>
}

function GroupPage({ id }: { id: string }) {
  const { data, error, loading, refresh } = useResource<GroupView>('/groups/' + encodeURIComponent(id), 10_000)
  const scrollOnLoad = Boolean(data?.isHost)
  useEffect(() => {
    if (scrollOnLoad && window.location.hash === '#neuer-termin') document.getElementById('neuer-termin')?.scrollIntoView()
  }, [scrollOnLoad])
  if (loading) return <p className="load-card" role="status">Gruppe wird geladen …</p>
  if (!data) return <><BackLink href="/mitspielen">Zu den Spielrunden</BackLink><LoadFailure message={error} retry={() => void refresh()} /></>
  const { group, isHost, rounds } = data
  const upcoming = rounds.filter(isUpcoming).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  const previous = rounds.filter(round => !isUpcoming(round)).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
  const latest = [...rounds].sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))[0]
  return <div className="internal" data-sport={group.sport}>
    <BackLink href={cameFromRounds ? returnToRounds : '/mitspielen#meine-runden'}>Zur Rundenübersicht</BackLink>
    <header className="page-intro"><p className="location">{sportName[group.sport]} · Berlin</p><h1>{group.title}</h1><p>Organisiert von {group.hostName}</p></header>
    {error && <Alert>{error}</Alert>}
    <div className="detail-grid">
      <section className="card">
        <h2>Nächste Runden</h2>
        {upcoming.length ? <div className="dashboard-list">{upcoming.map(round => <RoundListItem round={round} key={round.id} />)}</div>
          : <p className="muted empty-copy">Derzeit ist kein weiterer Termin geplant. Neue Termine erscheinen hier, sobald der Gastgeber sie einstellt.</p>}
        {previous.length > 0 && <div className="past-rounds">
          <h3>Vergangene und abgesagte Termine</h3>
          <div className="dashboard-list">{previous.map(round => <RoundListItem round={round} key={round.id} previous />)}</div>
        </div>}
      </section>
      {isHost && <section id="neuer-termin" className="card" aria-labelledby="neuer-termin-titel">
        <div className="section-icon"><CalendarDays size={23} aria-hidden="true" /></div>
        <h2 id="neuer-termin-titel">Nächsten Termin planen</h2>
        <p className="muted">Der Termin erscheint unter derselben Gruppe. Für die neue Runde gibt es einen eigenen Einladungslink.</p>
        <RoundForm group={group} previous={latest} />
      </section>}
    </div>
  </div>
}

async function shareRoundLink(
  title: string,
  link: string,
  setStatus: (message: string) => void,
  field?: HTMLInputElement | null,
) {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: `${title} · Sporty`, url: link })
      setStatus('Einladung geteilt.')
      return
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') return
    }
  }
  try {
    await navigator.clipboard.writeText(link)
    setStatus('Einladungslink kopiert.')
  } catch {
    field?.focus()
    field?.select()
    setStatus(field ? 'Der Link ist markiert und bereit zum Kopieren.' : 'Öffne unten den Einladungslink zum Kopieren.')
  }
}

function CreatedInviteBanner({ group, round }: { group: Group; round: Round }) {
  const [status, setStatus] = useState('')
  const link = new URL(roundHref(round.id), window.location.origin).href
  const canNativeShare = typeof navigator.share === 'function'
  return <section className="card created-invite-banner" aria-labelledby="round-created-title">
    <div className="created-invite-head">
      <CircleCheck size={22} aria-hidden="true" />
      <div>
        <h2 id="round-created-title">Runde gespeichert</h2>
        <p className="created-invite-summary">
          {sportName[group.sport]} · {shortDate(round.startsAt)}, {timeLabel(round.startsAt)} · {round.venue}
        </p>
        <p>Teile jetzt die Einladung mit deiner Gruppe.</p>
      </div>
    </div>
    <div className="created-invite-actions">
      <button className="button primary" type="button" onClick={() => void shareRoundLink(group.title, link, setStatus)}>
        <Share2 size={18} aria-hidden="true" /> Einladung teilen
      </button>
      {canNativeShare ? <button className="button secondary small" type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(link)
          setStatus('Einladungslink kopiert.')
        } catch {
          setStatus('Öffne unten den Einladungslink zum Kopieren.')
        }
      }}><Copy size={16} aria-hidden="true" /> Kopieren</button>
        : <a className="button secondary small" href="#einladung-teilen">Zum Link</a>}
    </div>
    {status && <p className="created-invite-status" role="status"><CircleCheck size={16} aria-hidden="true" /> {status}</p>}
  </section>
}

function ShareLink({ id, title }: { id: string; title: string }) {
  const field = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState('')
  const link = new URL(roundHref(id), window.location.origin).href
  const canNativeShare = typeof navigator.share === 'function'
  return <div className="share-box" id="einladung-teilen">
    <label htmlFor="round-link">Einladungslink</label>
    <div className="share-row">
      <input id="round-link" ref={field} readOnly value={link} onClick={(event) => event.currentTarget.select()} />
      <div className="share-actions">
        <button className="button primary small" type="button" onClick={() => void shareRoundLink(title, link, setStatus, field.current)}>
          <Share2 size={16} aria-hidden="true" /> Einladung teilen
        </button>
        {canNativeShare && <button className="button secondary small" type="button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(link)
            setStatus('Einladungslink kopiert.')
          } catch {
            field.current?.focus()
            field.current?.select()
            setStatus('Der Link ist markiert und bereit zum Kopieren.')
          }
        }}><Copy size={16} aria-hidden="true" /> Kopieren</button>}
      </div>
    </div>
    {status && <p className="share-status" role="status"><CircleCheck size={15} aria-hidden="true" /> {status}</p>}
  </div>
}

function RoundFeedShare({ id, postId, canShare, refresh }: {
  id: string
  postId?: string | null
  canShare: boolean
  refresh: () => Promise<void>
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function publish() {
    setBusy(true)
    setError('')
    try {
      await api('/community/rounds/' + encodeURIComponent(id) + '/share', {
        method: 'POST', data: {},
      })
      setConfirm(false)
      await refresh()
    } catch (reason) {
      setError(errorMessage(reason))
    } finally { setBusy(false) }
  }

  if (postId) return <div className="round-feed-share">
    <p className="muted" role="status">Im Sport-Feed geteilt.</p>
    <a className="button secondary small" href={'/app?post=' + encodeURIComponent(postId)}>Zum Beitrag</a>
  </div>
  if (!canShare) return null
  return <div className="round-feed-share">
    {confirm ? <>
      <p className="muted">Sporty veröffentlicht den Namen, Termin und Treffpunkt der Runde und verlinkt die Rundenseite. Dein Anzeigename ist dabei sichtbar.</p>
      <div className="row-actions">
        <button className="button primary small" type="button" disabled={busy} onClick={() => void publish()}>
          {busy ? 'Wird geteilt …' : 'Jetzt im Feed teilen'}
        </button>
        <button className="button secondary small" type="button" disabled={busy} onClick={() => { setConfirm(false); setError('') }}>Zurück</button>
      </div>
    </> : <button className="button secondary small" type="button" onClick={() => setConfirm(true)}>Im Sport-Feed teilen</button>}
    {error && <Alert>{error}</Alert>}
  </div>
}

function RoundDetails({ group, round }: { group: Group; round: Round }) {
  const maps = 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: round.address })
  return <div className="round-facts">
    <div><CalendarDays size={22} aria-hidden="true" /><div><span>Termin</span><strong>{dateLabel(round.startsAt)}</strong><small>{timeLabel(round.startsAt)} · {round.durationMinutes} Minuten</small></div></div>
    <div><MapPin size={22} aria-hidden="true" /><div><span>Treffpunkt</span><strong>{round.venue}</strong><small>{round.address}</small><a className="text-link" href={maps} target="_blank" rel="noreferrer">In Karte öffnen</a></div></div>
    <div><Users size={22} aria-hidden="true" /><div><span>{group.sport === 'bjj' ? 'Gürtel oder Niveau' : 'Spielniveau'}</span><strong>{round.level}</strong><small>{round.openSpots} von {round.capacity} {round.capacity === 1 ? 'Platz' : 'Plätzen'} frei</small></div></div>
    <div><span className="euro" aria-hidden="true">€</span><div><span>Pro Person</span><strong>{costLabel(round.costCents)}</strong></div></div>
  </div>
}

function CalendarLinks({ group, round }: { group: Group; round: Round }) {
  return <div className="calendar-actions" aria-label="Kalender">
    <button type="button" className="button secondary small" onClick={() => downloadCalendar(group, round)}><Download size={17} aria-hidden="true" /> Kalenderdatei (.ics)</button>
    <a className="button secondary small" href={googleCalendar(group, round)} target="_blank" rel="noreferrer">Google Kalender</a>
  </div>
}

function RoundPage({ id }: { id: string }) {
  const key = encodeURIComponent(id)
  const { data, error, loading, refresh } = useResource<RoundView>('/rounds/' + key, 7000)
  const [busy, setBusy] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [actionError, setActionError] = useState('')
  const [cancelError, setCancelError] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const cancelTriggerRef = useRef<HTMLButtonElement>(null)
  const cancelPanelRef = useRef<HTMLDivElement>(null)
  const statusBannerRef = useRef<HTMLElement>(null)

  const closeCancelConfirm = useCallback((restoreFocus = true) => {
    setConfirmCancel(false)
    setCancelError('')
    if (restoreFocus) {
      window.requestAnimationFrame(() => cancelTriggerRef.current?.focus())
    }
  }, [])

  useEffect(() => {
    if (!confirmCancel) return
    cancelPanelRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !cancelling) {
        event.preventDefault()
        closeCancelConfirm(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmCancel, cancelling, closeCancelConfirm])

  async function action(path: string, method: 'POST' | 'PATCH', payload: unknown) {
    if (busy) return
    setActionError('')
    setBusy(true)
    try {
      await api('/rounds/' + key + path, { method, data: payload })
      await refresh()
    } catch (reason) {
      setActionError(errorMessage(reason))
    } finally { setBusy(false) }
  }

  async function cancelRound() {
    if (busy || cancelling) return
    setCancelError('')
    setActionError('')
    setBusy(true)
    setCancelling(true)
    try {
      await api('/rounds/' + key + '/cancel', { method: 'POST', data: {} })
      setConfirmCancel(false)
      await refresh()
      window.requestAnimationFrame(() => statusBannerRef.current?.focus())
    } catch (reason) {
      setCancelError(errorMessage(reason))
    } finally {
      setBusy(false)
      setCancelling(false)
    }
  }

  if (loading) return <p className="load-card" role="status">Runde wird geladen …</p>
  if (!data) return <><BackLink href="/mitspielen">Zu den Spielrunden</BackLink><LoadFailure message={error} retry={() => void refresh()} /></>
  const { group, round, isHost, myRequest, nextRound } = data
  const upcoming = isUpcoming(round)
  const cancelled = round.state === 'cancelled'
  const groupTarget = roundNavigation(groupHref(group.id))
  const nextDateHref = groupHref(group.id) + '#neuer-termin'
  const nextDateTarget = roundNavigation(nextDateHref)

  const requestAction = (requestId: string, decision: 'accept' | 'decline' | 'withdraw') =>
    action('/requests/' + encodeURIComponent(requestId), 'PATCH', { action: decision })

  return <div className="internal" data-sport={group.sport}>
    <div className="round-links">
      {cameFromRounds && <BackLink href={returnToRounds}>Zur Rundenübersicht</BackLink>}
      <BackLink href={groupTarget}>Zur Gruppe</BackLink>
    </div>
    <header className="page-intro round-intro">
      <p className="location">{sportName[group.sport]} · Berlin</p>
      <h1>{group.title}</h1>
      <p className="round-intro-time"><CalendarDays size={16} aria-hidden="true" /> <time dateTime={round.startsAt}>{dateLabel(round.startsAt)} · {timeLabel(round.startsAt)}</time></p>
      <p className="round-intro-host"><MapPin size={15} aria-hidden="true" /> <span>{round.venue} · organisiert von {group.hostName}</span></p>
    </header>
    {error && <Alert>{error}</Alert>}
    {cancelled && <section ref={statusBannerRef} tabIndex={-1} className="card round-status-banner is-cancelled" role="status" aria-labelledby="round-status-title">
      <div className="round-status-head">
        <CircleX size={22} aria-hidden="true" />
        <div>
          <h2 id="round-status-title">Runde abgesagt</h2>
          <p>{isHost
            ? 'Dieser Termin wurde abgesagt. Gäste können keinen Platz mehr anfragen.'
            : 'Der Gastgeber hat diesen Termin abgesagt. Eine Teilnahme ist nicht mehr möglich.'}</p>
        </div>
      </div>
      {isHost && <div className="round-status-actions">
        <a className="button primary" href={nextDateTarget}><CalendarDays size={18} aria-hidden="true" /> Nächsten Termin planen</a>
      </div>}
    </section>}
    {!cancelled && !upcoming && isHost && <section className="card round-status-banner is-past" role="status" aria-labelledby="round-status-title">
      <div className="round-status-head">
        <CalendarDays size={22} aria-hidden="true" />
        <div>
          <h2 id="round-status-title">Termin vergangen</h2>
          <p>Plane direkt den nächsten Termin für „{group.title}“ in derselben Gruppe.</p>
        </div>
      </div>
      <div className="round-status-actions">
        <a className="button primary" href={nextDateTarget}><CalendarDays size={18} aria-hidden="true" /> Nächsten Termin planen</a>
      </div>
    </section>}
    {isHost && upcoming && justCreatedRound && <CreatedInviteBanner group={group} round={round} />}
    <div className="detail-grid round-detail-grid">
      {(isHost || !cancelled) && <ParticipationPanel data={data} busy={busy} error={actionError}
        invite={isHost && upcoming ? <>
          <ShareLink id={round.id} title={group.title} />
          <RoundFeedShare id={round.id} postId={data.feedPostId} canShare={upcoming} refresh={refresh} />
        </> : undefined}
        onRequest={name => void action('/requests', 'POST', { name })}
        onDecision={(requestId, decision) => void requestAction(requestId, decision)}>
        {isHost ? upcoming && <section className="host-management" aria-labelledby="host-management-title">
          <h3 id="host-management-title">Verwaltung</h3>
          <div className="host-management-actions">
            <a className="button secondary" href={nextDateTarget}><CalendarDays size={18} aria-hidden="true" /> Nächsten Termin planen</a>
            {!confirmCancel && <button ref={cancelTriggerRef} className="text-button" type="button" disabled={busy} onClick={() => { setCancelError(''); setConfirmCancel(true) }}>Runde absagen</button>}
          </div>
          {confirmCancel && <div ref={cancelPanelRef} id="cancel-round-confirm" className="cancel-confirm" role="region" aria-labelledby="cancel-round-title" tabIndex={-1}>
            <div className="cancel-confirm-head">
              <AlertTriangle size={19} aria-hidden="true" />
              <h4 id="cancel-round-title">Runde wirklich absagen?</h4>
            </div>
            <dl className="cancel-summary">
              <div><dt>Runde</dt><dd>{group.title}</dd></div>
              <div><dt>Termin</dt><dd>{dateLabel(round.startsAt)} · {timeLabel(round.startsAt)}</dd></div>
              <div><dt>Treffpunkt</dt><dd>{round.venue}</dd></div>
            </dl>
            <p className="fine-print">Alle Teilnehmenden sehen danach den Status „Runde abgesagt“. Anfragen und Zusagen sind dann nicht mehr möglich.</p>
            {cancelError && <Alert>{cancelError}</Alert>}
            <div className="row-actions">
              <button className="button danger small" type="button" disabled={busy} aria-busy={cancelling || undefined} onClick={() => void cancelRound()}>
                {cancelling ? 'Wird abgesagt …' : 'Runde endgültig absagen'}
              </button>
              <button className="button secondary small" type="button" disabled={busy} onClick={() => closeCancelConfirm(true)}>Zurück</button>
            </div>
          </div>}
        </section> : upcoming && myRequest?.status === 'accepted' && <CalendarLinks group={group} round={round} />}
      </ParticipationPanel>}
      <section className="card appointment">
        <h2>Zur Runde</h2>
        <RoundDetails group={group} round={round} />
        {isHost && upcoming && <CalendarLinks group={group} round={round} />}
      </section>
    </div>
    <section className="card next-card">
      <div className="section-icon"><Clock3 size={22} aria-hidden="true" /></div>
      <div><h2>Beim nächsten Mal</h2><p className="muted">{nextRound ? 'Spiel mit derselben Gruppe weiter.' : 'Neue Termine findest du auf der Gruppenseite.'}</p>
        {nextRound ? <RoundListItem round={nextRound} /> : <a className="text-link" href={groupTarget}>Gruppe ansehen</a>}</div>
    </section>
  </div>
}

function App() {
  const path = window.location.pathname
  const route = path.match(/^\/(r|g)\/([A-Za-z0-9_-]+)\/?$/)
  if (route?.[1] === 'r') return <Shell><RoundPage id={route[2]} /></Shell>
  if (route?.[1] === 'g') return <Shell><GroupPage id={route[2]} /></Shell>
  if (/^\/mitspielen\/?$/.test(path) || path === '/') return <Shell><Home /></Shell>
  return <Shell><div className="load-card card"><h1>Seite nicht gefunden</h1><p className="muted">Prüfe deinen Einladungslink oder öffne die Startseite.</p><BackLink href="/">Zur Startseite</BackLink></div></Shell>
}

createRoot(document.getElementById('root')!).render(<App />)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => undefined) })
}
