import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode, type RefObject } from 'react'
import {
  ArrowLeft, ArrowRight, CalendarDays, Check, ChevronDown, ChevronRight, CircleHelp,
  Clapperboard, Compass, Flag, Globe, House, Layers, MapPin, MessageCircle,
  Plus, Send, Shield, ShoppingBag, SquarePlus, Trophy, UserRound, Users, X,
} from 'lucide-react'
import { AccountOptions, AccountPanel, useSportyAccount, type SportyAccount } from './Account'
import { roundsOverviewHash } from '../pilot/src/data'
import { SportyMark, sportyIconUrl } from './Brand'
import { Matches, resetCommunityAttachments, SportFeed, SportReminders, type ComposerMode } from './Community'
import { CookieDialog } from './CookieDialog'
import { readCookieChoice, saveCookieChoice, type CookieChoice } from './cookiePreferences'
import { Discover, type ExploreSection } from './Discover'
import { placesHash, readPlacesView } from './placesReturn'
import { AdminTerminal, Profile, PublicProfilePage, baseLab, type LabSettings } from './Profile'
import { RoundsOverview } from './RoundsOverview'
import { SharedInbox, type MessagePeer } from './SharedInbox'
import { SharedMatch, hasConnection as sharedMatchAvailable } from './SharedMatch'
import { SportCatalog } from './SportCatalog'
import { SportIcon, hasCustomSportIcon } from './SportIcon'
import { SportWorld } from './SportWorld'
import { readSelectedTeams, resolveTeamTheme, saveSelectedTeam, teamsForSport } from './teamThemes'
import { Training } from './Training'
import { sportyStateKey, watchSportyTheme } from './sportyTheme'
import { getSportWorld, type WorldAction } from './sportWorlds'
import { coreSportLevels, getSportPresentation, sportRank } from './sportPersonalization'
import { describeSport, isCoreRoundSport, isFeaturedSport, type Sport } from './sports'
import './styles.css'
import './app-shell.css'
import './sport-personalization.css'
import './desktop.css'
import './welcome.css'

type Tab = 'home' | 'training' | 'matches' | 'discover' | 'profile' | 'more'
type Step = 'welcome' | 'interests' | 'location' | 'contacts' | 'guide'
type Modal = 'sports' | 'sport-catalog' | 'catalog' | 'inbox' | 'guide' | 'admin' | 'reset' | 'level' | null

const publicRoundsPath = import.meta.env.VITE_SPORTY_ROUNDS_PATH as string | undefined
const sharedApp = Boolean(publicRoundsPath)
const people = [
  { name: 'Mila Hart', place: 'Tennis · Berlin', initials: 'MH', sport: 'tennis' },
  { name: 'Samir Lopes', place: 'BJJ · Berlin', initials: 'SL', sport: 'bjj' },
  { name: 'Noah Vidal', place: 'Tennis · Barcelona', initials: 'NV', sport: 'tennis' },
]
const tour = [
  { label: 'Öffne deine Sportwelt', text: 'Wähle in der Navigation deinen Sport und finde die Aktionen, die zu ihm passen.', Icon: Layers },
  { label: 'Finde deine Leute', text: 'Teile Beiträge, schreibe anderen und finde eine Runde auf deinem Niveau.', Icon: Users },
  { label: 'Plane, was als Nächstes ansteht', text: 'Entdecke Orte und Veranstaltungen oder halte eine Einheit im Kalender fest.', Icon: CalendarDays },
]
const destinations = [
  { label: 'Orte & Buchung', section: 'bookings', Icon: MapPin },
  { label: 'Marktplatz', section: 'market', Icon: ShoppingBag },
  { label: 'Turniere', section: 'events', Icon: Clapperboard },
  { label: 'Bestenlisten', section: 'rankings', Icon: Trophy },
] as const

interface SportyState {
  complete: boolean
  sports: Sport[]
  city: string
  contacts: string[]
  primary: Sport | null
  defaultSport: Sport | null
  levels: Partial<Record<Sport, string>>
  interactions: Record<Sport, number>
  dismissed: Sport[]
  lab: LabSettings
  messages: Record<string, string[]>
  blocked: string[]
  reported: string[]
}

const initial: SportyState = {
  complete: false, sports: [], city: 'Berlin', contacts: [],
  primary: null, defaultSport: null, levels: {}, interactions: { tennis: 0, bjj: 0 },
  dismissed: [], lab: baseLab, messages: {}, blocked: [], reported: [],
}

function readState(): SportyState {
  try {
    const saved = JSON.parse(localStorage.getItem(sportyStateKey) || 'null')
    if (!saved) return initial
    const { lab: savedLab, provider: _demoProvider, ...preferences } = saved
    const { theme, icon } = savedLab ?? {}
    const lab: LabSettings = {
      theme: theme === 'light' || theme === 'dark' ? theme : baseLab.theme,
      icon: icon === 'tennis' || icon === 'bjj' ? icon : baseLab.icon,
    }
    return { ...initial, ...preferences, lab }
  } catch {
    return initial
  }
}

function Wordmark({ size = 34 }: { size?: number }) {
  return <span className="wordmark"><SportyMark size={size} /><span>sporty<span className="wordmark-dot">.</span></span></span>
}

function GuideContent() {
  return <div className="tour-list">
    {tour.map(({ label, text, Icon }) => <div className="tour-item" key={label}>
      <span className="tour-icon"><Icon size={21} /></span>
      <div><strong>{label}</strong><p>{text}</p></div>
    </div>)}
  </div>
}

function Welcome({ proceed, auth }: { proceed: () => void; auth: SportyAccount }) {
  return <div className="welcome">
    <div className="welcome-art">
      <div className="welcome-court" />
      <div className="welcome-mat" />
      <div className="welcome-scrim" />
      <div className="welcome-caption">
        <span className="welcome-tag"><SportyMark size={20} /> Sporty</span>
        <h1>Dein Sport.<br />Deine Leute.</h1>
        <p>Teile, was du spielst, und finde Leute, die deinen Sport lieben.</p>
      </div>
    </div>
    <div className="welcome-panel">
      <Wordmark size={44} />
      <div className="welcome-intro">
        <h2>Willkommen bei Sporty.</h2>
        <p>Wähle deine Sportarten und entdecke, was in deiner Nähe passiert.</p>
      </div>
      <div className="welcome-actions">
        <button className="btn primary" onClick={proceed}>{auth.session?.account ? 'Weiter' : 'Als Gast starten'}</button>
        {auth.enabled && <AccountOptions auth={auth} />}
      </div>
      {publicRoundsPath && <a className="btn plain compact shared-match-entry" href={publicRoundsPath}>Zu den echten Spielrunden</a>}
    </div>
  </div>
}

function SportyWelcome({ auth, proceed, onCookies }: {
  auth: SportyAccount
  proceed: () => void
  onCookies: () => void
}) {
  const [showAccount, setShowAccount] = useState(Boolean(auth.outcome))
  return <main className="sporty-welcome" aria-labelledby="sporty-welcome-title">
    <div className="sporty-welcome-content">
      <div className="sporty-welcome-brand"><Wordmark size={49} /></div>
      <h1 id="sporty-welcome-title">Dein Sport.<br /><span>Deine Leute.</span></h1>
      <p>Teile, was du spielst. Finde Menschen, die deinen Sport lieben.</p>
      <div className="sporty-welcome-actions">
        <button className="btn primary" type="button" onClick={proceed}>Sporty öffnen <ArrowRight size={19} aria-hidden="true" /></button>
        {auth.enabled && <button className="btn plain" type="button" aria-expanded={showAccount}
          aria-controls="welcome-account" onClick={() => setShowAccount(!showAccount)}>
          Anmelden oder registrieren
        </button>}
        {auth.enabled && <div id="welcome-account" hidden={!showAccount}><AccountOptions auth={auth} /></div>}
      </div>
    </div>
    <footer className="sporty-welcome-footer">
      {publicRoundsPath && <a href={publicRoundsPath}>Spielrunden</a>}
      <button type="button" onClick={onCookies}>Cookie-Einstellungen</button>
    </footer>
  </main>
}

function Onboarding({ state, auth, onChange, onComplete, onCookies }: {
  state: SportyState
  auth: SportyAccount
  onChange: (state: Partial<SportyState>) => void
  onComplete: () => void
  onCookies: () => void
}) {
  const [step, setStep] = useState<Step>('welcome')
  const [manual, setManual] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locationFeedback, setLocationFeedback] = useState('')
  const [contactsPreview, setContactsPreview] = useState(false)
  const geoRequest = useRef(0)
  const route: Step[] = sharedApp ? ['welcome', 'interests', 'location', 'guide'] : ['welcome', 'interests', 'location', 'contacts', 'guide']
  const index = route.indexOf(step)
  const accountId = auth.session?.account?.id

  useEffect(() => {
    if (accountId) setStep((current) => current === 'welcome' ? 'interests' : current)
  }, [accountId])

  function locate() {
    if (!navigator.geolocation) {
      setLocationFeedback('Auf diesem Gerät kannst du die Stadt manuell wählen.')
      setManual(true)
      return
    }
    setLocating(true)
    const request = ++geoRequest.current
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== geoRequest.current) return
        const aroundBerlin = Math.hypot(coords.latitude - 52.52, coords.longitude - 13.40) < 0.5
        if (aroundBerlin) {
          onChange({ city: 'Berlin' })
          setStep(sharedApp ? 'guide' : 'contacts')
        } else {
          setLocationFeedback('Standort erlaubt. Wähle deine Stadt.')
          setManual(true)
        }
        setLocating(false)
      },
      () => {
        if (request !== geoRequest.current) return
        setLocationFeedback('Wähle deine Stadt manuell oder fahre mit Berlin fort.')
        setLocating(false)
        setManual(true)
      },
      { enableHighAccuracy: false, maximumAge: 300000, timeout: 8000 },
    )
  }

  function toggleContact(name: string) {
    onChange({ contacts: state.contacts.includes(name) ? state.contacts.filter((person) => person !== name) : [...state.contacts, name] })
  }

  if (step === 'welcome') {
    const proceed = () => setStep('interests')
    return sharedApp ? <SportyWelcome auth={auth} proceed={proceed} onCookies={onCookies} /> : <Welcome auth={auth} proceed={proceed} />
  }

  function changeStep(next: Step) {
    geoRequest.current += 1
    setLocating(false)
    setStep(next)
  }

  const next = () => step === 'guide' ? onComplete() : changeStep(route[index + 1])

  return <div className="onboarding">
    <div className="onboarding-toolbar">
      <button className="icon-button" aria-label="Zurück" onClick={() => changeStep(route[index - 1])}><ArrowLeft size={22} /></button>
      <Wordmark size={31} />
      <span aria-hidden="true" className="toolbar-spacer" />
    </div>
    <span className="sr-only" role="status">{`Schritt ${index} von ${route.length - 1}`}</span>
    <div className="onboarding-progress" aria-hidden="true">
      {route.slice(1).map((item, progressIndex) => <span key={item} data-filled={progressIndex < index} />)}
    </div>
    <div className="onboarding-body">
      {step === 'interests' && <>
        <h1>Welche Sportarten magst du?</h1>
        <p>Wähle deine Sportarten. Du kannst auch eine eigene hinzufügen.</p>
        <SportCatalog selected={state.sports} onChange={(next) => onChange({ sports: next })} />
      </>}
      {step === 'location' && <>
        <span className="onboarding-symbol"><MapPin size={30} /></span>
        <h1>Sport in deiner Nähe.</h1>
        <p>Deine Stadt hilft uns, Mitspieler, Trainingsangebote und Orte in deiner Nähe zu zeigen.</p>
        {manual ? <div className="location-form">
          {locationFeedback && <p role="status">{locationFeedback}</p>}
          <label htmlFor="city">Stadt</label>
          <select id="city" value={state.city} onChange={(event) => onChange({ city: event.target.value })}>
            {['Berlin', 'London', 'Paris', 'Barcelona', 'São Paulo', 'New York', 'Tokyo'].map((city) => <option key={city}>{city}</option>)}
          </select>
        </div> : <button className="btn secondary location-manual" onClick={() => { geoRequest.current += 1; setLocating(false); setManual(true) }}><MapPin size={18} /> Stadt manuell wählen</button>}
      </>}
      {step === 'contacts' && <>
        <span className="onboarding-symbol"><Users size={30} /></span>
        <h1>Finde Leute, die du kennst.</h1>
        <p>Wähle erste Profile, die dich interessieren. Die Kontaktsuche verwendet Beispieldaten.</p>
        {contactsPreview ? <div className="contact-list">
          {people.map((person) => <div className="contact-row" key={person.name}>
            <span className={`person-avatar tone-${person.sport}`}>{person.initials}</span>
            <div><strong>{person.name}</strong><small>{person.place}</small></div>
            <button className="btn secondary compact" aria-pressed={state.contacts.includes(person.name)} onClick={() => toggleContact(person.name)}>{state.contacts.includes(person.name) ? 'Gefolgt' : 'Folgen'}</button>
          </div>)}
        </div> : <button className="btn secondary location-manual" onClick={() => setContactsPreview(true)}><Users size={19} /> Kontakte verknüpfen · Demo</button>}
      </>}
      {step === 'guide' && <>
        <h1>Was du auf Sporty machen kannst.</h1>
        <GuideContent />
      </>}
    </div>
    <div className="onboarding-actions">
      {step === 'location' && !manual ? <>
        <button className="btn primary" onClick={locate} disabled={locating}>{locating ? 'Standort wird abgefragt …' : 'Standort erlauben'}</button>
        <button className="btn plain" onClick={next}>Nicht erlauben</button>
      </> : <>
        <button className="btn primary" onClick={next} disabled={step === 'interests' && !state.sports.length}>{step === 'guide' ? 'Sporty öffnen' : step === 'contacts' && !contactsPreview ? 'Überspringen' : 'Weiter'}</button>
        {step === 'contacts' && contactsPreview && <button className="btn plain" onClick={next}>Überspringen</button>}
      </>}
    </div>
  </div>
}

function useScrollHeader(enabled: boolean) {
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    const header = ref.current
    if (!enabled || !header) return

    const readScroll = () => Math.min(
      Math.max(0, window.scrollY),
      Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
    )
    let previous = readScroll()
    let turn = previous
    let direction = 0
    let frame = 0
    header.dataset.scroll = previous <= 4 ? 'top' : 'floating'

    const update = () => {
      frame = 0
      const position = readScroll()
      const current = header.dataset.scroll
      let next = current
      if (position <= 4) {
        next = 'top'
        direction = 0
      } else if (position !== previous) {
        const nextDirection = Math.sign(position - previous)
        if (nextDirection !== direction) {
          direction = nextDirection
          turn = previous
        }
        if (direction > 0 && position - turn >= 12) next = 'hidden'
        else if (turn - position >= 12 || current === 'top') next = 'floating'
      }
      if (next !== current) header.dataset.scroll = next
      previous = position
    }

    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update) }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [enabled])

  return ref
}

function ModalPanel({ title, children, onClose, className = '', returnFocus }: {
  title: string
  children: ReactNode
  onClose: () => void
  className?: string
  returnFocus?: RefObject<HTMLButtonElement | null>
}) {
  const element = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = element.current
    if (!dialog) return
    dialog.showModal()
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = before
      if (returnFocus) window.requestAnimationFrame(() => {
        if (!document.querySelector('dialog[open]')) returnFocus.current?.focus({ preventScroll: true })
      })
    }
  }, [returnFocus])

  return <dialog ref={element} className={`app-dialog ${className}`} onCancel={(event) => { event.preventDefault(); onClose() }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose() }} aria-label={title}>
    <div className="dialog-content">
      <header className="dialog-head"><h2>{title}</h2><button className="icon-button" aria-label="Schließen" onClick={onClose}><X size={21} /></button></header>
      {children}
    </div>
  </dialog>
}

function SportSelector({ state, current, onSelect, onManage }: {
  state: SportyState
  current: Sport | null
  onSelect: (sport: Sport | null) => void
  onManage: () => void
}) {
  return <div className="sport-selector">
    <button type="button" className="select-sport-row" onClick={() => onSelect(null)} aria-pressed={!current}>
      <span className="selector-symbol"><House size={21} /></span>
      <span><strong>Übersicht</strong><small>Alle deine Sportarten</small></span>
      {!current ? <Check className="sport-option-check" size={18} aria-hidden="true" /> : sharedApp && <ChevronRight className="sport-option-arrow" size={17} aria-hidden="true" />}
    </button>
    {state.sports.map((sport) => <button type="button" className="select-sport-row" key={sport} onClick={() => onSelect(sport)} aria-pressed={sport === current} data-sport={sport}>
      {hasCustomSportIcon(sport)
        ? <span className="selector-symbol selector-symbol--sport" data-sport={sport}><SportIcon sport={sport} size={21} /></span>
        : <SportyMark size={43} sport={isFeaturedSport(sport) ? sport : 'sporty'} />}
      <span><strong>{describeSport(sport).label}</strong><small>{state.primary === sport ? 'Priorisierte Sportart' : sharedApp ? getSportWorld(sport).eyebrow : 'Sportwelt öffnen'}</small></span>
      {sport === current ? <Check className="sport-option-check" size={18} aria-hidden="true" /> : sharedApp && <ChevronRight className="sport-option-arrow" size={17} aria-hidden="true" />}
    </button>)}
    {sharedApp ? <button className="select-sport-row sport-manage-row" type="button" onClick={onManage}>
      <span className="selector-symbol"><Plus size={21} aria-hidden="true" /></span>
      <span><strong>Weitere Sportarten</strong></span>
      <ChevronRight className="sport-option-arrow" size={17} aria-hidden="true" />
    </button> : <button className="btn secondary" type="button" onClick={onManage}><Plus size={17} /> Sportarten bearbeiten</button>}
  </div>
}

function Overview({ state, onTraining, onMatches, onExplore }: {
  state: SportyState
  onTraining: () => void
  onMatches: () => void
  onExplore: (section: ExploreSection) => void
}) {
  return <section className="daily-overview">
    <div className="overview-lead">
      <div><p className="location-label"><MapPin size={15} /> {state.city}</p><h1>Deine Sportwelt</h1></div>
    </div>
    <div className="daily-actions">
      <button onClick={onMatches}><Users size={17} /> Mitspielen</button>
      <button onClick={() => onExplore('bookings')}><MapPin size={17} /> Orte & Plätze</button>
      <button onClick={() => onExplore('events')}><Clapperboard size={17} /> Sportevents</button>
      <button onClick={onTraining}><CalendarDays size={17} /> Trainingsplan</button>
    </div>
  </section>
}

function LevelPicker({ sport, current, save }: { sport: Sport; current?: string; save: (value: string) => void }) {
  const [selection, setSelection] = useState(current ?? '')
  const rank = sportRank(sport)
  const freeRank = !rank && getSportPresentation(sport).level === 'Gürtel'

  return <form className="level-form" onSubmit={(event) => { event.preventDefault(); if (selection.trim()) save(selection.trim()) }}>
    <p>{rank || freeRank ? 'Wähle deine Erfahrung oder ergänze deinen Rang freiwillig.' : 'Wähle, wie viel Erfahrung du in dieser Sportart hast.'}</p>
    <div className="choice-chips">
      {coreSportLevels.map((level) => <button type="button" className="choice-chip" aria-pressed={selection === level} onClick={() => setSelection(level)} key={level}>{level}</button>)}
    </div>
    {rank && <><label htmlFor="sport-level">{rank.label}</label>
    <select id="sport-level" value={rank.options.includes(selection) ? selection : ''} onChange={(event) => setSelection(event.target.value)}>
      <option value="">Freiwillige Angabe</option>
      {rank.options.map((level) => <option key={level}>{level}</option>)}
    </select></>}
    {freeRank && <label>Gürtelgrad (freiwillig)<input maxLength={40} placeholder="z. B. Gelbgurt"
      value={coreSportLevels.includes(selection) ? '' : selection} onChange={event => setSelection(event.target.value)} /></label>}
    <button className="btn primary" disabled={!selection.trim()}>Niveau speichern</button>
  </form>
}

function Inbox({ state, target, onTarget, onChange }: {
  state: SportyState
  target: string
  onTarget: (name: string) => void
  onChange: (state: Partial<SportyState>) => void
}) {
  const [draft, setDraft] = useState('')
  const names = [...new Set([...state.contacts, ...people.map(({ name }) => name), ...Object.keys(state.messages), target])].filter(Boolean)
  const blocked = state.blocked.includes(target)
  const reported = state.reported.includes(target)
  const send = (event: FormEvent) => {
    event.preventDefault()
    const message = draft.trim()
    if (!target || !message || blocked) return
    onChange({ messages: { ...state.messages, [target]: [...(state.messages[target] ?? []), message] } })
    setDraft('')
  }
  return <div className="inbox">
    <div className="inbox-people" aria-label="Gespräche">
      {names.map((name) => <button key={name} className="choice-chip" aria-pressed={name === target} onClick={() => { onTarget(name); setDraft('') }}>{name}</button>)}
    </div>
    {target ? <>
      <div className="chat-header"><strong>{target}</strong><span>Lokaler Demo-Chat</span></div>
      <div className="chat-history" aria-live="polite">
        {state.messages[target]?.length ? state.messages[target].map((message, index) => <p className="chat-bubble" key={index}>{message}</p>) : <p>Starte ein Gespräch.</p>}
      </div>
      <form className="chat-compose" onSubmit={send}>
        <label htmlFor="chat-draft" className="sr-only">Nachricht schreiben</label>
        <input id="chat-draft" value={draft} disabled={blocked} onChange={(event) => setDraft(event.target.value)} placeholder={blocked ? 'Profil blockiert' : 'Nachricht schreiben …'} />
        <button className="btn primary" aria-label="Nachricht senden" disabled={!draft.trim() || blocked}><Send size={18} /></button>
      </form>
      <div className="chat-tools">
        <button className="btn plain compact" onClick={() => onChange({ blocked: blocked ? state.blocked.filter((name) => name !== target) : [...state.blocked, target] })}><Shield size={16} /> {blocked ? 'Entblocken' : 'Blockieren'}</button>
        <button className="btn plain compact" disabled={reported} onClick={() => onChange({ reported: [...state.reported, target] })}><Flag size={16} /> {reported ? 'Gemeldet · Demo' : 'Melden'}</button>
      </div>
    </> : <p>Wähle ein Gespräch aus.</p>}
  </div>
}

function PublicProfileEntry({ id }: { id: string }) {
  const [savedTheme] = useState(() => readState().lab.theme)
  useEffect(() => watchSportyTheme(savedTheme), [savedTheme])
  return <PublicProfilePage id={id} />
}

function App() {
  const [state, setState] = useState(readState)
  const [cookieChoice, setCookieChoice] = useState(() => sharedApp ? readCookieChoice() : null)
  const [cookieSettings, setCookieSettings] = useState(false)
  const auth = useSportyAccount(Boolean(publicRoundsPath))
  const openRounds = sharedApp && location.hash === roundsOverviewHash
  const openPlaces = sharedApp && location.hash === placesHash
  const [restoredPlaces, setRestoredPlaces] = useState(() => openPlaces ? readPlacesView() : null)
  const linkedSport = new URLSearchParams(location.search).get('rundensport')
  const roundScope = linkedSport && state.sports.includes(linkedSport) ? linkedSport : null
  const placeScope = restoredPlaces?.sport && state.sports.includes(restoredPlaces.sport) ? restoredPlaces.sport : null
  const [sport, setSport] = useState<Sport | null>(() => openRounds ? roundScope
    : openPlaces ? placeScope
    : state.defaultSport && state.sports.includes(state.defaultSport) ? state.defaultSport : null)
  const [tab, setTab] = useState<Tab>(() => state.complete && auth.outcome ? 'profile' : openRounds ? 'matches' : openPlaces ? 'discover' : 'home')
  const [section, setSection] = useState<ExploreSection>('bookings')
  const [exploreCity, setExploreCity] = useState<string | null>(null)
  const [placeFilter, setPlaceFilter] = useState<'club' | 'Open Mat'>()
  const [modal, setModal] = useState<Modal>(() => !sharedApp && state.complete && new URLSearchParams(location.search).get('admin') === '1' ? 'admin' : null)
  const [target, setTarget] = useState('')
  const [messagePeer, setMessagePeer] = useState<MessagePeer | null>(null)
  const [nudgeReady, setNudgeReady] = useState(false)
  const [waitingLevel, setWaitingLevel] = useState<Sport | null>(null)
  const [composerMode, setComposerMode] = useState<ComposerMode | null>(null)
  const [selectedTeams, setSelectedTeams] = useState(readSelectedTeams)
  const [viewingLinkedPost, setViewingLinkedPost] = useState(() => sharedApp && new URLSearchParams(location.search).has('post'))
  const sportTrigger = useRef<HTMLButtonElement>(null)
  const scrollHeader = useScrollHeader(sharedApp && state.complete)

  useEffect(() => {
    try { localStorage.setItem(sportyStateKey, JSON.stringify(state)) } catch { /* Allows the demo to run without browser storage. */ }
  }, [state])

  useEffect(() => {
    setNudgeReady(false)
    if (!sport) return
    const timer = window.setTimeout(() => setNudgeReady(true), 14000)
    return () => window.clearTimeout(timer)
  }, [sport])

  useEffect(() => watchSportyTheme(state.lab.theme), [state.lab.theme, sport, state.complete])

  useEffect(() => {
    document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.setAttribute('href', sportyIconUrl(state.lab.icon))
  }, [state.lab.icon])

  function patch(values: Partial<SportyState>) { setState((previous) => ({ ...previous, ...values })) }

  function navigate(next: Tab, scope = sport) {
    setComposerMode(null)
    setTab(next)
    if (next !== 'discover') setRestoredPlaces(null)
    if (sharedApp && (next === 'matches' || location.hash === roundsOverviewHash || (openPlaces && next !== 'discover'))) {
      const url = new URL(location.href)
      url.hash = next === 'matches' ? roundsOverviewHash : ''
      if (next === 'matches' && scope) url.searchParams.set('rundensport', scope)
      else url.searchParams.delete('rundensport')
      history.replaceState(null, '', url.href)
    }
    window.scrollTo(0, 0)
  }

  function compose(mode: ComposerMode = 'text') {
    if (tab !== 'home') navigate('home')
    setComposerMode(mode)
  }

  function switchSport(next: Sport | null, landing: Tab = 'home') {
    setSport(next)
    setModal(null)
    navigate(landing, next)
  }

  function explore(next: ExploreSection, city?: string, filter?: 'club' | 'Open Mat') {
    if (city || filter) setRestoredPlaces(null)
    setExploreCity(city ?? null)
    setPlaceFilter(filter)
    setSection(next)
    navigate('discover')
  }

  function message(name: string) {
    setMessagePeer(null)
    setTarget(name)
    setModal('inbox')
  }

  function sharedMessage(peer: MessagePeer) {
    setMessagePeer(peer)
    setModal('inbox')
  }

  function markInteraction(event: MouseEvent<HTMLElement>) {
    if (!sport || state.defaultSport || state.dismissed.includes(sport) || (state.interactions[sport] ?? 0) >= 3) return
    const element = event.target instanceof Element ? event.target.closest('button, a') : null
    if (!element) return
    setState((previous) => ({ ...previous, interactions: { ...previous.interactions, [sport]: (previous.interactions[sport] ?? 0) + 1 } }))
  }

  function updateSports(next: Sport[]) {
    if (!next.length) return
    patch({
      sports: next,
      primary: state.primary && next.includes(state.primary) ? state.primary : null,
      defaultSport: state.defaultSport && next.includes(state.defaultSport) ? state.defaultSport : null,
    })
    if (sport && !next.includes(sport)) switchSport(null)
  }

  function resetDemo() {
    for (const key of Object.keys(localStorage)) {
      if (/^sporty[.:-]/i.test(key)) localStorage.removeItem(key)
    }
    resetCommunityAttachments()
    setState(initial)
    setSport(null)
    setModal(null)
    setTab('home')
    setRestoredPlaces(null)
    setComposerMode(null)
    window.history.replaceState(null, '', location.pathname)
    window.scrollTo(0, 0)
  }

  function chooseCookies(choice: CookieChoice) {
    saveCookieChoice(choice)
    setCookieChoice(choice)
    setCookieSettings(false)
  }

  const cookieDialog = sharedApp && (!cookieChoice || cookieSettings) &&
    <CookieDialog current={cookieChoice} onChoose={chooseCookies} onClose={() => setCookieSettings(false)} />

  if (!state.complete) return <>
    <Onboarding state={state} auth={auth} onChange={patch} onCookies={() => setCookieSettings(true)} onComplete={() => {
      patch({ complete: true })
      if (openPlaces) switchSport(placeScope, 'discover')
      else switchSport(openRounds ? roundScope : state.sports.length === 1 ? state.sports[0] : null, openRounds ? 'matches' : 'home')
    }} />
    {cookieDialog}
  </>

  const selectedSports = state.primary && state.sports.includes(state.primary)
    ? [state.primary, ...state.sports.filter((item) => item !== state.primary)] : state.sports
  const active = sport ?? selectedSports[0] ?? 'tennis'
  const featured = isFeaturedSport(sport) ? sport : null
  const world = sport ? getSportWorld(sport) : null
  const presentation = sport ? getSportPresentation(sport) : null
  const alternateWorld = presentation && !featured && presentation.theme !== 'open'
  const roundUrl = isCoreRoundSport(active) ? `${publicRoundsPath}?sport=${active}` : publicRoundsPath

  function showMatches(selected: Sport) {
    if (selected !== active) setSport(selected)
    navigate('matches', selected === active ? sport : selected)
  }
  function worldAction(action: WorldAction) {
    switch (action) {
      case 'matches':
        if (sharedApp && sport && !featured) compose('invitation')
        else showMatches(active)
        return
      case 'feed':
        if (tab !== 'home') navigate('home')
        window.requestAnimationFrame(() => document.getElementById('world-feed')?.scrollIntoView({ block: 'start' }))
        return
      case 'clubs':
        explore('bookings', undefined, 'club')
        return
      case 'training':
      case 'profile':
        navigate(action)
        return
      default:
        explore(action)
    }
  }

  const showNudge = sport && nudgeReady && !state.defaultSport && !state.dismissed.includes(sport) && (state.interactions[sport] ?? 0) >= 3
  const links = [
    { label: sharedApp ? 'Feed' : world?.nav.home ?? 'Home', Icon: House, value: 'home' },
    { label: sharedApp && !alternateWorld ? 'Runden' : world?.nav.matches ?? 'Mitspielen', Icon: Users, value: 'matches' },
    { label: sharedApp ? (featured === 'bjj' ? 'BJJ' : world?.title ?? 'Alle') : 'Sport wechseln', Icon: Layers, value: 'sport' },
    { label: sharedApp && !alternateWorld ? 'Entdecken' : presentation?.online ? 'Online' : world?.nav.discover ?? 'Entdecken', Icon: Compass, value: 'discover' },
    { label: sharedApp ? 'Profil' : world?.nav.profile ?? 'Profil', Icon: UserRound, value: 'profile' },
  ] as const
  const activeTabIndex = links.findIndex(({ value }) => value === tab)
  const activeTeam = tab === 'home' ? resolveTeamTheme(sport, selectedTeams) : null
  const availableTeams = tab === 'home' ? teamsForSport(sport) : []
  const appStyle = activeTeam ? {
    '--team-accent-light': activeTeam.accentLight,
    '--team-accent-dark': activeTeam.accentDark,
    '--team-ink-light': activeTeam.inkLight,
    '--team-ink-dark': activeTeam.inkDark,
    '--team-banner-bg': activeTeam.bannerBg,
  } as CSSProperties : undefined

  return <div className={sharedApp ? 'app app--shared' : 'app'} data-page={tab} data-sport={sport ?? 'all'} data-sport-world={presentation?.theme} data-world-tone={world?.tone} data-world-layout={world?.layout} data-team-accent={activeTeam ? 'true' : undefined} style={appStyle}>
    <header className="topbar" ref={scrollHeader}>
      <div className="topbar-inner">
        <button className="brand-button" aria-label={world ? `${world.title} Startseite` : 'Sporty-Übersicht öffnen'} onClick={() => navigate('home')}>
          {world && !sharedApp ? <span className="world-masthead">
            <SportyMark sport={featured ?? 'sporty'} size={32} /><strong>{world.title}</strong>
          </span> : <Wordmark size={sharedApp ? 29 : 34} />}
        </button>
        <div className="topbar-actions">
          {sharedApp && <button className="icon-button compose-trigger" type="button" aria-label="Beitrag erstellen" aria-haspopup="dialog" title="Beitrag erstellen" onClick={() => compose()}><SquarePlus size={23} strokeWidth={1.7} /></button>}
          <button className="icon-button inbox-trigger" type="button" aria-label="Nachrichten öffnen" aria-haspopup="dialog" title="Nachrichten öffnen" onClick={() => message('')}><MessageCircle size={22} strokeWidth={1.7} /></button>
        </div>
      </div>
    </header>
    <div className="app-layout">
      {sharedApp && <a className="desktop-skip-link" href="#main">Zum Inhalt springen</a>}
      <nav className={sharedApp ? 'navigation glass-navigation' : 'navigation'} aria-label="Hauptnavigation">
        {sharedApp && <div className="desktop-nav-brand">
          <button type="button" className="brand-button" aria-label="Sporty-Übersicht öffnen" onClick={() => navigate('home')}>
            <Wordmark size={35} />
          </button>
        </div>}
        {sharedApp && <span className="glass-selection" aria-hidden="true" hidden={activeTabIndex < 0}
          style={{ '--glass-index': activeTabIndex } as CSSProperties} />}
        {links.map(({ value, label, Icon }) => <button key={value} ref={value === 'sport' ? sportTrigger : undefined} className="nav-link" aria-current={tab === value ? 'page' : undefined}
          data-tab={value} aria-label={value === 'sport' ? 'Sport wechseln' : undefined}
          aria-description={sharedApp && value === 'sport' ? `Aktuell: ${world?.title ?? 'Alle deine Sportarten'}` : undefined}
          aria-haspopup={value === 'sport' ? 'dialog' : undefined} aria-expanded={value === 'sport' ? modal === 'sports' : undefined}
          onClick={() => {
            if (value === 'sport') setModal('sports')
            else if (value === 'discover' && world) worldAction('bookings')
            else navigate(value)
          }}>
          <span className="nav-icon">
            {sharedApp && value === 'sport' && sport && hasCustomSportIcon(sport)
              ? <SportIcon sport={sport} size={21} strokeWidth={1.9} />
              : <Icon size={22} strokeWidth={tab === value ? 2.15 : 1.75} aria-hidden="true" />}
          </span>
          <span className="nav-label">{sharedApp && value === 'sport' && <span className="desktop-sport-label" aria-hidden="true">Sport · </span>}{label}</span>
          {sharedApp && value === 'sport' && <ChevronDown className="nav-sport-chevron" size={12} aria-hidden="true" />}
        </button>)}
        {sharedApp && <div className="desktop-nav-actions">
          <button type="button" className="nav-link" aria-haspopup="dialog" onClick={() => message('')}>
            <MessageCircle size={21} strokeWidth={1.75} aria-hidden="true" /> <span>Nachrichten</span>
          </button>
          <button type="button" className="desktop-post-button" aria-haspopup="dialog" onClick={() => compose()}>
            <SquarePlus size={19} aria-hidden="true" /> <span>Beitrag erstellen</span>
          </button>
        </div>}
        {!sharedApp && <div className="desktop-nav-tail">
          <button className="nav-link" onClick={() => setModal('guide')}><CircleHelp size={21} /><span>Kurzanleitung</span></button>
          <span className="demo-indicator">Sporty-Prototyp</span>
        </div>}
      </nav>

      <main className="main-column" id="main" tabIndex={sharedApp ? -1 : undefined} onClickCapture={markInteraction}>
        {tab === 'home' && <>
          {sport && world ? <>
            <SportWorld key={sport} world={world} city={state.city} level={state.levels[sport]} onAction={worldAction} compact={sharedApp}
              onFindOpenMat={sharedApp && featured === 'bjj' ? () => explore('bookings', undefined, 'Open Mat') : undefined}
              onCompose={compose}
              onLevel={() => { setWaitingLevel(sport); setModal('level') }} />
            {sharedApp && availableTeams.length > 0 && <div className="sport-team-bar" role="group" aria-label="Team-Akzent wählen">
              <span className="sport-team-label">Team</span>
              <button type="button" className="sport-team-pill" aria-pressed={!activeTeam}
                onClick={() => setSelectedTeams(saveSelectedTeam(sport, null))}>Standard</button>
              {availableTeams.map((team) => <button key={team.id} type="button" className="sport-team-pill"
                aria-pressed={activeTeam?.id === team.id}
                onClick={() => setSelectedTeams(saveSelectedTeam(sport, activeTeam?.id === team.id ? null : team.id))}>
                <span className="sport-team-dot" style={{ background: team.accentDark }} aria-hidden="true" />
                {team.shortName}
              </button>)}
            </div>}
            {showNudge && <div className="inline-prompt">
              <span className="prompt-icon"><House size={21} /></span>
              <div><strong>{describeSport(sport).label} direkt beim Start?</strong><p>Öffne beim nächsten Besuch gleich diese Sportwelt.</p></div>
              <div className="prompt-actions"><button className="btn primary compact" onClick={() => patch({ defaultSport: sport })}>Festlegen</button>
                <button className="btn plain compact" onClick={() => patch({ dismissed: [...state.dismissed, sport] })}>Nicht jetzt</button></div>
            </div>}
          </> : sharedApp ? (!viewingLinkedPost && <h1 className="app-feed-heading">Feed</h1>)
            : <Overview state={state} onTraining={() => navigate('training')} onMatches={() => showMatches(active)} onExplore={explore} />}
          <div id="world-feed">
            <SportFeed key={`${sport ?? 'all'}:${auth.session?.account?.id ?? 'guest'}`} sport={active} sports={sport ? undefined : selectedSports} onNavigate={navigate} onMessage={message}
              onMatch={showMatches} onExplore={explore} initialFollowing={state.contacts} blocked={state.blocked}
              shared={sharedApp} roundsPath={publicRoundsPath} onSharedMessage={sharedMessage}
              onExitLinkedPost={() => setViewingLinkedPost(false)}
              composerMode={composerMode} onCompose={compose} onCloseComposer={() => setComposerMode(null)}
              showOverview={false} feedTitle={world ? `${world.title} im Feed` : 'Feed'} />
          </div>
        </>}
        {tab === 'training' && <Training sports={selectedSports.map(describeSport)} initialSport={sport} />}
        {tab === 'matches' && (sharedApp ? <RoundsOverview sport={sport} heading={alternateWorld ? world?.nav.matches : undefined}
          createHref={roundUrl ?? '/mitspielen'} onInvite={() => compose('invitation')} /> : <>
          <Matches key={active} sport={active} onNavigate={navigate} onMessage={message} blocked={state.blocked}
            matchTitle={world?.nav.matches} matchDescription={world?.primary.action === 'matches' ? world.primary.detail : undefined} />
          {active === 'tennis' && sharedMatchAvailable && <a className="btn secondary compact shared-match-entry" href="?shared-match=1">Privates Testmatch mit Chat</a>}
        </>)}
        {tab === 'discover' && <Discover key={`${sport ?? 'all'}:${exploreCity ?? state.city}:${placeFilter ?? 'all'}`} sport={sport}
          shared={sharedApp} roundsPath={publicRoundsPath} restoredPlaces={restoredPlaces ?? undefined}
          initialPlaceFilter={placeFilter} city={exploreCity ?? state.city} section={section} onSection={setSection}
          onMessage={message} onInvite={() => compose('invitation')} />}
        {tab === 'profile' && <Profile shared={sharedApp} showAccountOnEntry={Boolean(auth.outcome)} accountId={auth.session?.account?.id} sports={state.sports} focusSport={sport} city={state.city} primary={state.primary} defaultSport={state.defaultSport} settings={state.lab} levels={state.levels}
          onChooseSports={() => setModal('catalog')} onPrimary={(primary) => patch({ primary })} onDefault={(defaultSport) => patch({ defaultSport })}
          onLevel={(item, level) => patch({ levels: { ...state.levels, [item]: level } })} onSettings={(lab) => patch({ lab })}
          onCookieSettings={sharedApp ? () => setCookieSettings(true) : undefined}
          onAdmin={() => setModal('admin')} onGuide={() => setModal('guide')} onMessage={() => message('')} onReset={() => setModal('reset')}
          accountPanel={auth.enabled && <>
            <AccountPanel auth={auth} />
            <section className="sp-profile-panel" aria-label="Training">
              <button type="button" className="btn plain compact" onClick={() => navigate('training')}><CalendarDays size={18} /> Trainingsplan und Logbuch</button>
            </section>
          </>} />}
        {tab === 'more' && <div className="launch-grid">{destinations.map(({ label, section: item, Icon }) => <button key={item} onClick={() => explore(item)}><Icon size={20} />{label}</button>)}</div>}
      </main>

      {sharedApp && tab === 'home' && <aside className="desktop-discovery" aria-label="Schnellzugriff auf Entdecken">
        <div className="desktop-discovery-head"><span><Compass size={21} aria-hidden="true" /></span>
          <div><h2>Entdecken</h2><p>{state.city}</p></div>
        </div>
        <div className="desktop-discovery-links">
          <button type="button" onClick={() => explore('bookings')}><MapPin size={18} aria-hidden="true" /><span>{presentation?.place ?? 'Sportstätten'}</span></button>
          <button type="button" onClick={() => explore('events')}><CalendarDays size={18} aria-hidden="true" /><span>Turniere</span></button>
          <button type="button" onClick={() => explore('rankings')}><Trophy size={18} aria-hidden="true" /><span>Bestenlisten</span></button>
        </div>
      </aside>}

      {!sharedApp && <aside className="right-column">
        <div className="rail-card">
          <div className="rail-heading"><MapPin size={18} /><h2>{world?.nav.discover ?? 'Deine Region'}</h2></div>
          <strong>{state.city}</strong><p>{world?.primary.detail ?? 'Mitspieler, Orte und Veranstaltungen in der Nähe.'}</p>
          <button className="btn secondary compact" onClick={() => world ? worldAction(world.primary.action) : explore('bookings')}>
            {world?.primary.label ?? 'Orte ansehen'}
          </button>
        </div>
        {!world && <div className="rail-card">
          <div className="rail-heading"><Globe size={18} /><h2>Außerhalb deiner Stadt</h2></div>
          <div className="rail-cities"><span>Barcelona</span><span>São Paulo</span><span>London</span></div>
          <p>Beispielinhalte aus weiteren Regionen.</p>
        </div>}
      </aside>}
    </div>

    {cookieDialog}
    {!sharedApp && <SportReminders />}
    {modal === 'sports' && <ModalPanel title="Sport wechseln" className={sharedApp ? 'sport-switch-dialog' : ''} returnFocus={sportTrigger} onClose={() => setModal(null)}>
      <SportSelector state={state} current={sport} onSelect={switchSport} onManage={() => setModal('sport-catalog')} />
    </ModalPanel>}
    {(modal === 'catalog' || modal === 'sport-catalog') && <ModalPanel title="Deine Sportarten" returnFocus={modal === 'sport-catalog' ? sportTrigger : undefined} onClose={() => setModal(null)}>
      <SportCatalog selected={state.sports} onChange={updateSports} requireSport />
      <button className="btn primary dialog-action" onClick={() => setModal(null)}>Fertig</button>
    </ModalPanel>}
    {modal === 'guide' && <ModalPanel title="Kurzanleitung" onClose={() => setModal(null)}><GuideContent /><button className="btn primary dialog-action" onClick={() => setModal(null)}>Verstanden</button></ModalPanel>}
    {modal === 'inbox' && <ModalPanel title="Nachrichten" className={sharedApp ? 'desktop-inbox-dialog' : ''} onClose={() => setModal(null)}>
      {sharedApp ? <SharedInbox target={messagePeer} onTarget={setMessagePeer} /> : <Inbox state={state} target={target} onTarget={setTarget} onChange={patch} />}
    </ModalPanel>}
    {modal === 'admin' && <ModalPanel title="Admin-Terminal" className="admin-dialog" onClose={() => setModal(null)}><AdminTerminal settings={state.lab} onClose={() => setModal(null)} /></ModalPanel>}
    {modal === 'level' && waitingLevel && <ModalPanel title={`Dein Niveau · ${describeSport(waitingLevel).label}`} onClose={() => setModal(null)}>
      <LevelPicker sport={waitingLevel} current={state.levels[waitingLevel]} save={(level) => { patch({ levels: { ...state.levels, [waitingLevel]: level } }); setModal(null) }} />
    </ModalPanel>}
    {modal === 'reset' && <ModalPanel title={sharedApp ? 'Geräteeinstellungen zurücksetzen?' : 'Demo zurücksetzen?'} onClose={() => setModal(null)}>
      <p>{sharedApp ? 'Sportauswahl, Darstellungsoptionen und lokale Trainingsdaten werden auf diesem Gerät entfernt.' : 'Deine lokalen Demo-Daten werden entfernt und Sporty startet wieder beim Onboarding.'}</p>
      <button className="btn danger dialog-action" onClick={resetDemo}>{sharedApp ? 'Geräteeinstellungen zurücksetzen' : 'Demo zurücksetzen'}</button>
    </ModalPanel>}
    <span className="sr-only" aria-live="polite">{state.defaultSport ? `${describeSport(state.defaultSport).label} ist deine Startseite.` : ''}</span>
  </div>
}

const element = document.getElementById('root')
if (publicRoundsPath && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => undefined) })
}
if (element) {
  const entry = new URL(window.location.href)
  const publicProfileId = entry.searchParams.get('profil')
  if (publicRoundsPath && publicProfileId) {
    createRoot(element).render(<PublicProfileEntry id={publicProfileId} />)
  } else if (publicRoundsPath && entry.hash === '#meine-runden') {
    window.location.replace(`${publicRoundsPath}${entry.search}${entry.hash}`)
  } else if (!publicRoundsPath && entry.searchParams.get('shared-match') === '1') {
    entry.searchParams.delete('shared-match')
    entry.hash = ''
    createRoot(element).render(<main className="shared-match-page"><SharedMatch onClose={() => window.location.assign(entry)} /></main>)
  } else {
    createRoot(element).render(<App />)
  }
}
