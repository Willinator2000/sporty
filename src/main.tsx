import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import {
  Apple, ArrowLeft, CalendarDays, Check, CircleDot, CircleHelp,
  ChevronRight, Clapperboard, Compass, Crosshair, Dumbbell, Flag, Globe, House, Layers, MapPin, MessageCircle,
  Plus, Send, Shield, ShoppingBag, Swords, Trophy, UserRound, Users, X,
} from 'lucide-react'
import { SportyMark, sportyIconUrl } from './Brand'
import { Matches, resetCommunityAttachments, SportFeed, SportReminders } from './Community'
import { Discover, type ExploreSection } from './Discover'
import { AdminTerminal, Profile, baseLab, type LabSettings } from './Profile'
import { SportCatalog } from './SportCatalog'
import { Training, trainingOverview } from './Training'
import { describeSport, isFeaturedSport, type Sport } from './sports'
import './styles.css'

type Tab = 'home' | 'training' | 'matches' | 'discover' | 'profile' | 'more'
type Step = 'welcome' | 'interests' | 'location' | 'contacts' | 'guide'
type Provider = 'guest' | 'apple' | 'google'
type Modal = 'sports' | 'catalog' | 'inbox' | 'guide' | 'admin' | 'reset' | 'level' | null

const STORAGE_KEY = 'sporty.app.v1'
const people = [
  { name: 'Mila Hart', place: 'Tennis · Berlin', initials: 'MH', sport: 'tennis' },
  { name: 'Samir Lopes', place: 'BJJ · Berlin', initials: 'SL', sport: 'bjj' },
  { name: 'Noah Vidal', place: 'Tennis · Barcelona', initials: 'NV', sport: 'tennis' },
]
const tour = [
  { label: 'Trainingsplan und Logbuch', text: 'Plane deine Woche und halte fest, was du trainiert hast.', Icon: CalendarDays },
  { label: 'Finde deine Leute', text: 'Schau im Feed vorbei, folge Spielern und finde ein Match auf deinem Niveau.', Icon: Users },
  { label: 'Spiel in deiner Nähe', text: 'Entdecke Plätze, Trainer, Vereine und BJJ-Gyms rund um die Stadt.', Icon: MapPin },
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
  provider: Provider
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
  complete: false, sports: [], city: 'Berlin', provider: 'guest', contacts: [],
  primary: null, defaultSport: null, levels: {}, interactions: { tennis: 0, bjj: 0 },
  dismissed: [], lab: baseLab, messages: {}, blocked: [], reported: [],
}

function readState(): SportyState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!saved) return initial
    const { theme, icon } = saved.lab ?? {}
    const lab: LabSettings = {
      theme: theme === 'light' || theme === 'dark' ? theme : baseLab.theme,
      icon: icon === 'tennis' || icon === 'bjj' ? icon : baseLab.icon,
    }
    return { ...initial, ...saved, lab }
  } catch {
    return initial
  }
}

function KindIcon({ sport, size = 18 }: { sport: Sport; size?: number }) {
  if (sport === 'tennis') return <CircleDot size={size} />
  if (describeSport(sport).category === 'Kampfsport') return <Swords size={size} />
  return <Dumbbell size={size} />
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

function Welcome({ choose }: { choose: (provider: Provider) => void }) {
  return <div className="welcome">
    <div className="welcome-art">
      <div className="welcome-court" />
      <div className="welcome-mat" />
      <div className="welcome-scrim" />
      <div className="welcome-caption">
        <span className="welcome-tag"><SportyMark size={20} /> Sporty</span>
        <h1>Dein Sport.<br />Deine Leute.</h1>
        <p>Plane dein Training, finde deine Community und bleib auf dem Laufenden.</p>
      </div>
    </div>
    <div className="welcome-panel">
      <Wordmark size={44} />
      <div className="welcome-intro">
        <h2>Willkommen bei Sporty.</h2>
        <p>Wähle deine Sportarten und entdecke, was in deiner Nähe passiert.</p>
      </div>
      <div className="welcome-actions">
        <button className="btn primary" onClick={() => choose('guest')}>Als Gast starten</button>
        <button className="btn secondary provider" onClick={() => choose('apple')}><Apple size={19} /> Mit Apple fortfahren</button>
        <button className="btn secondary provider" onClick={() => choose('google')}><span className="google-mark" aria-hidden="true">G</span> Mit Google fortfahren</button>
      </div>
      <p className="welcome-demo"><Shield size={15} /> Private Demo · Apple und Google werden simuliert.</p>
    </div>
  </div>
}

function Onboarding({ state, onChange, onComplete }: {
  state: SportyState
  onChange: (state: Partial<SportyState>) => void
  onComplete: () => void
}) {
  const [step, setStep] = useState<Step>('welcome')
  const [manual, setManual] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locationFeedback, setLocationFeedback] = useState('')
  const [contactsPreview, setContactsPreview] = useState(false)
  const geoRequest = useRef(0)
  const route = ['welcome', 'interests', 'location', 'contacts', 'guide'] as const
  const index = route.indexOf(step)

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
          setStep('contacts')
        } else {
          setLocationFeedback('Standort erlaubt. Wähle deine Stadt für diese Demo.')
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
    return <Welcome choose={(provider) => { onChange({ provider }); setStep('interests') }} />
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
    <span className="sr-only" role="status">{`Schritt ${index} von 4`}</span>
    <div className="onboarding-progress" aria-hidden="true">
      {[1, 2, 3, 4].map((item) => <span key={item} data-filled={item <= index} />)}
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

function ModalPanel({ title, children, onClose, className = '' }: { title: string; children: ReactNode; onClose: () => void; className?: string }) {
  const element = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = element.current
    if (!dialog) return
    dialog.showModal()
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { dialog.close(); document.body.style.overflow = before }
  }, [])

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
    <button className="select-sport-row" onClick={() => onSelect(null)} aria-pressed={!current}>
      <span className="selector-symbol"><House size={21} /></span>
      <span><strong>Übersicht</strong><small>Alle deine Sportarten</small></span>
      {!current && <Check size={19} />}
    </button>
    {state.sports.map((sport) => <button className="select-sport-row" key={sport} onClick={() => onSelect(sport)} aria-pressed={sport === current}>
      <SportyMark size={43} sport={isFeaturedSport(sport) ? sport : 'sporty'} />
      <span><strong>{describeSport(sport).label}</strong><small>{state.primary === sport ? 'Priorisierte Sportart' : 'Sportwelt öffnen'}</small></span>
      {sport === current && <Check size={19} />}
    </button>)}
    <button className="btn secondary" onClick={onManage}><Plus size={17} /> Sportarten bearbeiten</button>
  </div>
}

function Overview({ state, onTraining, onMatches, onExplore }: {
  state: SportyState
  onTraining: () => void
  onMatches: () => void
  onExplore: (section: ExploreSection) => void
}) {
  const { upcoming } = trainingOverview(state.sports.map(describeSport))
  const trainingDate = upcoming && new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(upcoming.date + 'T12:00:00'))
  return <section className="daily-overview">
    <div className="overview-lead">
      <div><p className="location-label"><MapPin size={15} /> {state.city}</p><h1>Deine Sportwelt</h1></div>
    </div>
    <button className="next-training" onClick={onTraining}>
      <span className="next-training-icon"><CalendarDays size={24} /></span>
      <span>
        <small>{upcoming ? 'Nächstes Training' : 'Training'}</small>
        <strong>{upcoming ? upcoming.title : 'Deinen Trainingsplan öffnen'}</strong>
        {upcoming && <span>{trainingDate} · {upcoming.time} Uhr · {describeSport(upcoming.sport).label}</span>}
      </span>
      <ChevronRight size={18} />
    </button>
    <div className="daily-actions">
      <button onClick={onMatches}><Users size={17} /> Mitspielen</button>
      <button onClick={() => onExplore('bookings')}><MapPin size={17} /> Orte & Plätze</button>
      <button onClick={() => onExplore('events')}><Clapperboard size={17} /> Sportevents</button>
    </div>
  </section>
}

function SportHero({ sport, city, onMatch, onExplore, onTraining }: { sport: Sport; city: string; onMatch: () => void; onExplore: () => void; onTraining: () => void }) {
  const featured = isFeaturedSport(sport)
  return <section className={featured ? `sport-hero photo-${sport}` : 'sport-hero sport-hero-generic'}>
    <div className="sport-hero-content">
      <span className="hero-label"><KindIcon sport={sport} size={18} />{city} · {describeSport(sport).category}</span>
      <h1>{describeSport(sport).label}</h1>
      <div className="sport-hero-actions">
        <button className={`btn ${featured ? 'hero-ghost' : 'secondary'}`} onClick={onMatch}>{sport === 'tennis' ? 'Match finden' : 'Mittrainieren'}</button>
        <button className={`btn ${featured ? 'hero-ghost' : 'secondary'}`} onClick={onTraining}>Trainingsplan</button>
        {featured && <button className="btn primary" onClick={onExplore}>{sport === 'tennis' ? 'Freie Plätze' : 'Gyms entdecken'}</button>}
      </div>
    </div>
  </section>
}

function LevelPicker({ sport, current, save }: { sport: Sport; current?: string; save: (value: string) => void }) {
  const [selection, setSelection] = useState(current ?? '')
  const generalLevels = ['Anfänger', 'Intermediate', 'Fortgeschritten']
  const specificLevels = sport === 'tennis'
    ? Array.from({ length: 25 }, (_, index) => `LK ${index + 1}`)
    : sport === 'bjj' ? ['Weißgurt', 'Blaugurt', 'Lilagurt', 'Braungurt', 'Schwarzgurt'] : []

  return <form className="level-form" onSubmit={(event) => { event.preventDefault(); if (selection) save(selection) }}>
    <p>{sport === 'tennis' ? 'Wähle dein Niveau oder gib freiwillig deine Leistungsklasse an.' : sport === 'bjj' ? 'Wähle dein Niveau oder gib freiwillig deinen Gürtel an.' : 'Wähle dein aktuelles Niveau.'}</p>
    <div className="choice-chips">
      {generalLevels.map((level) => <button type="button" className="choice-chip" aria-pressed={selection === level} onClick={() => setSelection(level)} key={level}>{level}</button>)}
    </div>
    {specificLevels.length > 0 && <><label htmlFor="sport-level">{sport === 'tennis' ? 'Leistungsklasse' : 'Gürtelgrad'}</label>
    <select id="sport-level" value={specificLevels.includes(selection) ? selection : ''} onChange={(event) => setSelection(event.target.value)}>
      <option value="">Freiwillige Angabe</option>
      {specificLevels.map((level) => <option key={level}>{level}</option>)}
    </select></>}
    <button className="btn primary" disabled={!selection}>Niveau speichern</button>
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

function App() {
  const [state, setState] = useState(readState)
  const [sport, setSport] = useState<Sport | null>(() => state.defaultSport && state.sports.includes(state.defaultSport) ? state.defaultSport : null)
  const [tab, setTab] = useState<Tab>('home')
  const [section, setSection] = useState<ExploreSection>('bookings')
  const [exploreCity, setExploreCity] = useState<string | null>(null)
  const [modal, setModal] = useState<Modal>(() => state.complete && new URLSearchParams(location.search).get('admin') === '1' ? 'admin' : null)
  const [target, setTarget] = useState('')
  const [nudgeReady, setNudgeReady] = useState(false)
  const [waitingLevel, setWaitingLevel] = useState<Sport | null>(null)

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) } catch { /* Allows the demo to run without browser storage. */ }
  }, [state])

  useEffect(() => {
    setNudgeReady(false)
    if (!sport) return
    const timer = window.setTimeout(() => setNudgeReady(true), 14000)
    return () => window.clearTimeout(timer)
  }, [sport])

  useEffect(() => {
    const scheme = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const theme = state.lab.theme === 'system' ? (scheme.matches ? 'dark' : 'light') : state.lab.theme
      document.documentElement.dataset.theme = theme
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#151413' : '#f7f6f3')
    }
    apply()
    scheme.addEventListener('change', apply)
    return () => scheme.removeEventListener('change', apply)
  }, [state.lab.theme])

  useEffect(() => {
    document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.setAttribute('href', sportyIconUrl(state.lab.icon))
  }, [state.lab.icon])

  function patch(values: Partial<SportyState>) { setState((previous) => ({ ...previous, ...values })) }

  function navigate(next: Tab) {
    setTab(next)
    window.scrollTo(0, 0)
  }

  function switchSport(next: Sport | null) {
    setSport(next)
    setModal(null)
    navigate('home')
  }

  function explore(next: ExploreSection, city?: string) {
    setExploreCity(city ?? null)
    setSection(next)
    navigate('discover')
  }

  function message(name: string) {
    setTarget(name)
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
    window.history.replaceState(null, '', location.pathname)
    window.scrollTo(0, 0)
  }

  if (!state.complete) return <Onboarding state={state} onChange={patch} onComplete={() => { patch({ complete: true }); window.scrollTo(0, 0) }} />

  const selectedSports = state.primary && state.sports.includes(state.primary)
    ? [state.primary, ...state.sports.filter((item) => item !== state.primary)] : state.sports
  const active = sport ?? selectedSports[0] ?? 'tennis'
  const featured = isFeaturedSport(sport) ? sport : null

  function showMatches(selected: Sport) {
    if (selected !== active) setSport(selected)
    navigate('matches')
  }
  const showNudge = sport && nudgeReady && !state.defaultSport && !state.dismissed.includes(sport) && (state.interactions[sport] ?? 0) >= 3
  const links = [
    { label: 'Home', Icon: House, value: 'home' },
    { label: 'Training', Icon: CalendarDays, value: 'training' },
    { label: 'Sport wechseln', Icon: Layers, value: 'sport' },
    { label: 'Entdecken', Icon: Compass, value: 'discover' },
    { label: 'Profil', Icon: UserRound, value: 'profile' },
  ] as const

  return <div className="app" data-sport={sport ?? 'all'}>
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand-button" aria-label="Sporty-Übersicht öffnen" onClick={() => switchSport(null)}><Wordmark /></button>
        <div className="topbar-actions">
          <button className="icon-button inbox-trigger" aria-label="Nachrichten öffnen" onClick={() => message('')}><MessageCircle size={22} /></button>
        </div>
      </div>
    </header>
    <div className="app-layout">
      <nav className="navigation" aria-label="Hauptnavigation">
        {links.map(({ value, label, Icon }) => <button key={value} className="nav-link" aria-current={tab === value ? 'page' : undefined}
          aria-haspopup={value === 'sport' ? 'dialog' : undefined} aria-expanded={value === 'sport' ? modal === 'sports' : undefined}
          onClick={() => value === 'sport' ? setModal('sports') : navigate(value)}>
          <Icon size={22} strokeWidth={tab === value ? 2.35 : 1.8} /><span>{label}</span>
        </button>)}
        <div className="desktop-nav-tail">
          <button className="nav-link" onClick={() => setModal('guide')}><CircleHelp size={21} /><span>Kurzanleitung</span></button>
          <span className="demo-indicator">Sporty-Prototyp</span>
        </div>
      </nav>

      <main className="main-column" id="main" onClickCapture={markInteraction}>
        {tab === 'home' && <>
          {sport ? <>
            <SportHero sport={sport} city={state.city} onMatch={() => showMatches(sport)} onExplore={() => explore('bookings')} onTraining={() => navigate('training')} />
            {showNudge && <div className="inline-prompt">
              <span className="prompt-icon"><House size={21} /></span>
              <div><strong>{describeSport(sport).label} direkt beim Start?</strong><p>Öffne beim nächsten Besuch gleich diese Sportwelt.</p></div>
              <div className="prompt-actions"><button className="btn primary compact" onClick={() => patch({ defaultSport: sport })}>Festlegen</button>
                <button className="btn plain compact" onClick={() => patch({ dismissed: [...state.dismissed, sport] })}>Nicht jetzt</button></div>
            </div>}
            {!state.levels[sport] && <button className="level-banner" onClick={() => { setWaitingLevel(sport); setModal('level') }}><Crosshair size={18} /><span>{sport === 'tennis' ? 'Spielniveau oder LK ergänzen' : sport === 'bjj' ? 'Niveau oder Gürtel ergänzen' : 'Niveau ergänzen'}</span><Plus size={18} /></button>}
          </> : <Overview state={state} onTraining={() => navigate('training')} onMatches={() => showMatches(active)} onExplore={explore} />}
          <SportFeed key={sport ?? 'all'} sport={active} sports={sport ? undefined : selectedSports} onNavigate={navigate} onMessage={message}
            onExplore={explore} onMatch={showMatches} initialFollowing={state.contacts} blocked={state.blocked} />
        </>}
        {tab === 'training' && <Training sports={selectedSports.map(describeSport)} initialSport={sport} />}
        {tab === 'matches' && <Matches key={active} sport={active} onNavigate={navigate} onMessage={message} blocked={state.blocked} />}
        {tab === 'discover' && (sport && !featured ? <section className="generic-discover">
          <h1>{describeSport(sport).label} entdecken</h1>
          <p>Für diese Sportwelt sind noch keine lokalen Orte und Events hinterlegt.</p>
          <div className="daily-actions">
            <button onClick={() => navigate('matches')}><Users size={17} /> Mittrainieren</button>
            <button onClick={() => navigate('training')}><CalendarDays size={17} /> Trainingsplan</button>
          </div>
        </section> : <Discover key={`${featured ?? 'all'}:${exploreCity ?? state.city}`} sport={featured} city={exploreCity ?? state.city} section={section} onSection={setSection} onMessage={message} />)}
        {tab === 'profile' && <Profile sports={state.sports} city={state.city} primary={state.primary} defaultSport={state.defaultSport} settings={state.lab} levels={state.levels}
          onChooseSports={() => setModal('catalog')} onPrimary={(primary) => patch({ primary })} onDefault={(defaultSport) => patch({ defaultSport })}
          onLevel={(item, level) => patch({ levels: { ...state.levels, [item]: level } })} onSettings={(lab) => patch({ lab })}
          onAdmin={() => setModal('admin')} onGuide={() => setModal('guide')} onMessage={() => message('')} onReset={() => setModal('reset')} />}
        {tab === 'more' && <div className="launch-grid">{destinations.map(({ label, section: item, Icon }) => <button key={item} onClick={() => explore(item)}><Icon size={20} />{label}</button>)}</div>}
      </main>

      <aside className="right-column">
        <div className="rail-card">
          <div className="rail-heading"><MapPin size={18} /><h2>Deine Region</h2></div>
          <strong>{state.city}</strong><p>Mitspieler, Orte und Trainings in der Nähe.</p>
          <button className="btn secondary compact" onClick={() => explore('bookings')}>Karte öffnen</button>
        </div>
        <div className="rail-card">
          <div className="rail-heading"><Globe size={18} /><h2>Außerhalb deiner Stadt</h2></div>
          <div className="rail-cities"><span>Barcelona</span><span>São Paulo</span><span>London</span></div>
          <p>Beispielinhalte aus weiteren Regionen.</p>
        </div>
      </aside>
    </div>

    <SportReminders />
    {modal === 'sports' && <ModalPanel title="Sport wechseln" onClose={() => setModal(null)}><SportSelector state={state} current={sport} onSelect={switchSport} onManage={() => setModal('catalog')} /></ModalPanel>}
    {modal === 'catalog' && <ModalPanel title="Deine Sportarten" onClose={() => setModal(null)}>
      <SportCatalog selected={state.sports} onChange={updateSports} requireSport />
      <button className="btn primary dialog-action" onClick={() => setModal(null)}>Fertig</button>
    </ModalPanel>}
    {modal === 'guide' && <ModalPanel title="Kurzanleitung" onClose={() => setModal(null)}><GuideContent /><button className="btn primary dialog-action" onClick={() => setModal(null)}>Verstanden</button></ModalPanel>}
    {modal === 'inbox' && <ModalPanel title="Nachrichten" onClose={() => setModal(null)}><Inbox state={state} target={target} onTarget={setTarget} onChange={patch} /></ModalPanel>}
    {modal === 'admin' && <ModalPanel title="Admin-Terminal" className="admin-dialog" onClose={() => setModal(null)}><AdminTerminal settings={state.lab} onClose={() => setModal(null)} /></ModalPanel>}
    {modal === 'level' && waitingLevel && <ModalPanel title={`Dein Niveau · ${describeSport(waitingLevel).label}`} onClose={() => setModal(null)}>
      <LevelPicker sport={waitingLevel} current={state.levels[waitingLevel]} save={(level) => { patch({ levels: { ...state.levels, [waitingLevel]: level } }); setModal(null) }} />
    </ModalPanel>}
    {modal === 'reset' && <ModalPanel title="Demo zurücksetzen?" onClose={() => setModal(null)}>
      <p>Deine lokalen Demo-Daten werden entfernt und Sporty startet wieder beim Onboarding.</p>
      <button className="btn danger dialog-action" onClick={resetDemo}>Demo zurücksetzen</button>
    </ModalPanel>}
    <span className="sr-only" aria-live="polite">{state.defaultSport ? `${describeSport(state.defaultSport).label} ist deine Startseite.` : ''}</span>
  </div>
}

const element = document.getElementById('root')
if (element) createRoot(element).render(<App />)
