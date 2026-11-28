import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import {
  Apple, ArrowLeft, CalendarDays, Check, ChevronDown, CircleDot, CircleHelp,
  Clapperboard, Compass, Crosshair, Flag, Globe, House, MapPin, MessageCircle,
  Plus, Send, Settings2, Shield, ShoppingBag, Swords, Trophy, UserRound, Users, X,
} from 'lucide-react'
import { Matches, resetCommunityAttachments, SportFeed, SportReminders } from './Community'
import { Discover, type ExploreSection } from './Discover'
import { AdminTerminal, Profile, SportyMark, baseLab, type LabSettings, type Sport } from './Profile'
import './styles.css'

type Tab = 'home' | 'matches' | 'discover' | 'profile' | 'more'
type Step = 'welcome' | 'interests' | 'location' | 'contacts' | 'guide'
type Provider = 'guest' | 'apple' | 'google'
type Modal = 'sports' | 'inbox' | 'guide' | 'admin' | 'reset' | 'level' | null

const sportNames: Record<Sport, string> = { tennis: 'Tennis', bjj: 'Brazilian Jiu-Jitsu' }
const sports: Sport[] = ['tennis', 'bjj']
const STORAGE_KEY = 'sporty.app.v1'
const people = [
  { name: 'Mila Hart', place: 'Tennis · Berlin', initials: 'MH', sport: 'tennis' },
  { name: 'Samir Lopes', place: 'BJJ · Berlin', initials: 'SL', sport: 'bjj' },
  { name: 'Noah Vidal', place: 'Tennis · Barcelona', initials: 'NV', sport: 'tennis' },
]
const tour = [
  { label: 'Finde deine Leute', text: 'Schau im Feed vorbei, folge Spielern und finde ein Match auf deinem Niveau.', Icon: Users },
  { label: 'Spiel in deiner Nähe', text: 'Entdecke Plätze, Trainer, Vereine und BJJ-Gyms rund um die Stadt.', Icon: MapPin },
  { label: 'Bleib bei deinem Sport', text: 'Wechsle die Sportwelt, verfolge Turniere und sammle Erfolge in deinem Profil.', Icon: Trophy },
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
    return saved ? { ...initial, ...saved, lab: { ...baseLab, ...saved.lab } } : initial
  } catch {
    return initial
  }
}

function KindIcon({ sport, size = 18 }: { sport: Sport; size?: number }) {
  return sport === 'tennis' ? <CircleDot size={size} /> : <Swords size={size} />
}

function Wordmark({ brand, size = 34 }: { brand: LabSettings['brand']; size?: number }) {
  return <span className="wordmark"><SportyMark variant={brand} size={size} /><span>sporty<span className="wordmark-dot">.</span></span></span>
}

function GuideContent() {
  return <div className="tour-list">
    {tour.map(({ label, text, Icon }) => <div className="tour-item" key={label}>
      <span className="tour-icon"><Icon size={21} /></span>
      <div><strong>{label}</strong><p>{text}</p></div>
    </div>)}
  </div>
}

function Welcome({ choose, brand }: { choose: (provider: Provider) => void; brand: LabSettings['brand'] }) {
  return <div className="welcome">
    <div className="welcome-art">
      <div className="welcome-court" />
      <div className="welcome-mat" />
      <div className="welcome-scrim" />
      <div className="welcome-caption">
        <span className="welcome-tag"><Globe size={15} /> Sporty</span>
        <h1>Dein Sport.<br />Deine Leute.</h1>
        <p>Finde Mitspieler, trainiere in deiner Nähe und bleib mit deinem Sport verbunden.</p>
      </div>
    </div>
    <div className="welcome-panel">
      <Wordmark brand={brand} size={44} />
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

  function toggleSport(sport: Sport) {
    onChange({ sports: state.sports.includes(sport) ? state.sports.filter((item) => item !== sport) : [...state.sports, sport] })
  }

  function toggleContact(name: string) {
    onChange({ contacts: state.contacts.includes(name) ? state.contacts.filter((person) => person !== name) : [...state.contacts, name] })
  }

  if (step === 'welcome') {
    return <Welcome brand={state.lab.brand} choose={(provider) => { onChange({ provider }); setStep('interests') }} />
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
      <Wordmark brand={state.lab.brand} size={31} />
      <span aria-hidden="true" className="toolbar-spacer" />
    </div>
    <span className="sr-only" role="status">{`Schritt ${index} von 4`}</span>
    <div className="onboarding-progress" aria-hidden="true">
      {[1, 2, 3, 4].map((item) => <span key={item} data-filled={item <= index} />)}
    </div>
    <div className="onboarding-body">
      {step === 'interests' && <>
        <h1>Welche Sportarten magst du?</h1>
        <p>Wähle eine oder beide. Du kannst die Auswahl später anpassen.</p>
        <div className="interest-grid">
          {sports.map((sport) => <button key={sport} className={`interest-tile photo-${sport}`} onClick={() => toggleSport(sport)} aria-pressed={state.sports.includes(sport)}>
            <span className="tile-check">{state.sports.includes(sport) && <Check size={16} />}</span>
            <span className="tile-label"><KindIcon sport={sport} />{sportNames[sport]}</span>
          </button>)}
        </div>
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

function SportSelector({ state, current, onSelect }: { state: SportyState; current: Sport | null; onSelect: (sport: Sport | null) => void }) {
  return <div className="sport-selector">
    <button className="select-sport-row" onClick={() => onSelect(null)} aria-pressed={!current}>
      <span className="selector-symbol"><House size={21} /></span>
      <span><strong>Übersicht</strong><small>Alle deine Sportarten</small></span>
      {!current && <Check size={19} />}
    </button>
    {state.sports.map((sport) => <button className="select-sport-row" key={sport} onClick={() => onSelect(sport)} aria-pressed={sport === current}>
      <SportyMark size={43} sport={sport} variant={state.lab.brand} />
      <span><strong>{sportNames[sport]}</strong><small>{state.primary === sport ? 'Priorisierte Sportart' : 'Sportwelt öffnen'}</small></span>
      {sport === current && <Check size={19} />}
    </button>)}
  </div>
}

function SportCards({ selected, onSelect }: { selected: Sport[]; onSelect: (sport: Sport) => void }) {
  return <div className={`sport-card-grid ${selected.length === 1 ? 'single-card' : ''}`}>
    {selected.map((sport) => <button className={`sport-card photo-${sport}`} onClick={() => onSelect(sport)} key={sport}>
      <span className="sport-card-copy">
        <KindIcon sport={sport} size={20} />
        <strong>{sport === 'bjj' ? 'Jiu-Jitsu' : 'Tennis'}</strong>
        <span>{sport === 'tennis' ? 'Plätze, Matches und Training' : 'Gyms, Open Mats und Turniere'}</span>
      </span>
    </button>)}
  </div>
}

function Overview({ state, onSelect, onExplore, onGuide }: {
  state: SportyState
  onSelect: (sport: Sport) => void
  onExplore: (section: ExploreSection, city?: string) => void
  onGuide: () => void
}) {
  const selected = state.primary && state.sports.includes(state.primary)
    ? [state.primary, ...state.sports.filter((item) => item !== state.primary)] : state.sports

  return <>
    <section className="overview-lead">
      <div><p className="location-label"><MapPin size={16} /> {state.city}</p><h1>Deine Sportwelt.</h1>
        <p>Was in deinen Sportarten gerade los ist.</p></div>
      <button className="quick-help" onClick={onGuide} aria-label="Kurzanleitung öffnen"><CircleHelp size={23} /></button>
    </section>
    <SportCards selected={selected} onSelect={onSelect} />
    <div className="launch-grid" aria-label="Sporty entdecken">
      {destinations.map(({ label, section, Icon }) => <button key={section} onClick={() => onExplore(section)}><Icon size={20} /><span>{label}</span></button>)}
    </div>
    <section className="around-section">
      <div className="section-heading"><h2>Über Berlin hinaus</h2><span><Globe size={15} /> Demo</span></div>
      <div className="world-grid">
        <button onClick={() => onExplore('events', 'Barcelona')} className="world-card world-court">
          <span>Barcelona · Tennis</span><strong>Barcelona Clay Weekend</strong><small>Turniere ansehen</small>
        </button>
        <button onClick={() => onExplore('events', 'São Paulo')} className="world-card world-mat">
          <span>São Paulo · BJJ</span><strong>São Paulo Grappling Open</strong><small>Turniere ansehen</small>
        </button>
      </div>
    </section>
  </>
}

function SportHero({ sport, city, onMatch, onExplore }: { sport: Sport; city: string; onMatch: () => void; onExplore: () => void }) {
  return <section className={`sport-hero photo-${sport}`}>
    <div className="sport-hero-content">
      <span className="hero-label"><KindIcon sport={sport} size={19} />{city} · Sportwelt</span>
      <h1>{sport === 'tennis' ? 'Tennis.' : 'Jiu-Jitsu.'}</h1>
      <p>{sport === 'tennis' ? 'Von der ersten Rally bis zum Matchball.' : 'Finde dein Gym, deine Leute und deine nächste Matte.'}</p>
      <div className="sport-hero-actions">
        <button className="btn primary" onClick={onMatch}>{sport === 'tennis' ? 'Match finden' : 'Training finden'}</button>
        <button className="btn hero-ghost" onClick={onExplore}>{sport === 'tennis' ? 'Plätze entdecken' : 'Gyms entdecken'}</button>
      </div>
    </div>
  </section>
}

function LevelPicker({ sport, current, save }: { sport: Sport; current?: string; save: (value: string) => void }) {
  const [selection, setSelection] = useState(current ?? '')
  const generalLevels = ['Anfänger', 'Intermediate', 'Fortgeschritten']
  const specificLevels = sport === 'tennis'
    ? Array.from({ length: 25 }, (_, index) => `LK ${index + 1}`)
    : ['Weißgurt', 'Blaugurt', 'Lilagurt', 'Braungurt', 'Schwarzgurt']

  return <form className="level-form" onSubmit={(event) => { event.preventDefault(); if (selection) save(selection) }}>
    <p>Wähle dein Niveau oder gib freiwillig {sport === 'tennis' ? 'deine Leistungsklasse' : 'deinen Gürtel'} an.</p>
    <div className="choice-chips">
      {generalLevels.map((level) => <button type="button" className="choice-chip" aria-pressed={selection === level} onClick={() => setSelection(level)} key={level}>{level}</button>)}
    </div>
    <label htmlFor="sport-level">{sport === 'tennis' ? 'Leistungsklasse' : 'Gürtelgrad'}</label>
    <select id="sport-level" value={specificLevels.includes(selection) ? selection : ''} onChange={(event) => setSelection(event.target.value)}>
      <option value="">Freiwillige Angabe</option>
      {specificLevels.map((level) => <option key={level}>{level}</option>)}
    </select>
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
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#151814' : '#f6f7f2')
    }
    apply()
    scheme.addEventListener('change', apply)
    return () => scheme.removeEventListener('change', apply)
  }, [state.lab.theme])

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
    if (!sport || state.defaultSport || state.dismissed.includes(sport) || state.interactions[sport] >= 3) return
    const element = event.target instanceof Element ? event.target.closest('button, a') : null
    if (!element) return
    setState((previous) => ({ ...previous, interactions: { ...previous.interactions, [sport]: previous.interactions[sport] + 1 } }))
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

  const active = sport ?? state.primary ?? state.sports[0] ?? 'tennis'
  const showNudge = sport && nudgeReady && !state.defaultSport && !state.dismissed.includes(sport) && state.interactions[sport] >= 3
  const links = [
    { label: 'Home', Icon: House, value: 'home' },
    { label: 'Mitspielen', Icon: CalendarDays, value: 'matches' },
    ...(state.lab.mode === 'navigation' ? [{ label: 'Sport wechseln', Icon: Settings2, value: 'sport' }] as const : []),
    { label: 'Entdecken', Icon: Compass, value: 'discover' },
    { label: 'Profil', Icon: UserRound, value: 'profile' },
  ] as const

  return <div className="app" data-sport={sport ?? 'all'}>
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand-button" aria-label="Sporty-Übersicht öffnen" onClick={() => switchSport(null)}><Wordmark brand={state.lab.brand} /></button>
        <div className="topbar-actions">
          {state.lab.mode === 'header' && <button className="sport-trigger" onClick={() => setModal('sports')} aria-label="Sport wechseln">
            {sport ? <KindIcon sport={sport} size={17} /> : <Globe size={17} />}
            <span>{sport ? sport === 'bjj' ? 'BJJ' : 'Tennis' : 'Sportwelten'}</span>
            <ChevronDown size={15} />
          </button>}
          <button className="icon-button inbox-trigger" aria-label="Nachrichten öffnen" onClick={() => message('')}><MessageCircle size={22} /></button>
        </div>
      </div>
    </header>
    <div className="app-layout">
      <nav className="navigation" aria-label="Hauptnavigation">
        {links.map(({ value, label, Icon }) => <button key={value} className="nav-link" aria-current={tab === value ? 'page' : undefined} onClick={() => value === 'sport' ? setModal('sports') : navigate(value)}>
          <Icon size={22} strokeWidth={tab === value ? 2.35 : 1.8} /><span>{label}</span>
        </button>)}
        <div className="desktop-nav-tail">
          <button className="nav-link" onClick={() => setModal('guide')}><CircleHelp size={21} /><span>Kurzanleitung</span></button>
          <span className="demo-indicator">Sporty-Prototyp</span>
        </div>
      </nav>

      <main className="main-column" id="main" onClickCapture={markInteraction}>
        {tab === 'home' && (!sport ? <Overview state={state} onSelect={switchSport} onExplore={explore} onGuide={() => setModal('guide')} /> : <>
          <SportHero sport={sport} city={state.city} onMatch={() => navigate('matches')} onExplore={() => explore('bookings')} />
          {showNudge && <div className="inline-prompt">
            <span className="prompt-icon"><House size={21} /></span>
            <div><strong>{sportNames[sport]} direkt beim Start?</strong><p>Öffne beim nächsten Besuch gleich diese Sportwelt.</p></div>
            <div className="prompt-actions"><button className="btn primary compact" onClick={() => patch({ defaultSport: sport })}>Festlegen</button>
              <button className="btn plain compact" onClick={() => patch({ dismissed: [...state.dismissed, sport] })}>Nicht jetzt</button></div>
          </div>}
          {!state.levels[sport] && <button className="level-banner" onClick={() => { setWaitingLevel(sport); setModal('level') }}><Crosshair size={18} /><span>{sport === 'tennis' ? 'Spielniveau oder LK ergänzen' : 'Niveau oder Gürtel ergänzen'}</span><Plus size={18} /></button>}
          <SportFeed sport={sport} onNavigate={navigate} onMessage={message} onExplore={explore} initialFollowing={state.contacts} blocked={state.blocked} />
        </>)}
        {tab === 'matches' && <Matches key={active} sport={active} onNavigate={navigate} onMessage={message} blocked={state.blocked} />}
        {tab === 'discover' && <Discover key={`${sport ?? 'all'}:${exploreCity ?? state.city}`} sport={sport} city={exploreCity ?? state.city} section={section} onSection={setSection} onMessage={message} />}
        {tab === 'profile' && <Profile sports={state.sports} city={state.city} primary={state.primary} defaultSport={state.defaultSport} settings={state.lab} levels={state.levels}
          onSports={updateSports} onPrimary={(primary) => patch({ primary })} onDefault={(defaultSport) => patch({ defaultSport })}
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
    {modal === 'sports' && <ModalPanel title="Sport wechseln" onClose={() => setModal(null)}><SportSelector state={state} current={sport} onSelect={switchSport} /></ModalPanel>}
    {modal === 'guide' && <ModalPanel title="Kurzanleitung" onClose={() => setModal(null)}><GuideContent /><button className="btn primary dialog-action" onClick={() => setModal(null)}>Verstanden</button></ModalPanel>}
    {modal === 'inbox' && <ModalPanel title="Nachrichten" onClose={() => setModal(null)}><Inbox state={state} target={target} onTarget={setTarget} onChange={patch} /></ModalPanel>}
    {modal === 'admin' && <ModalPanel title="Admin-Terminal" className="admin-dialog" onClose={() => setModal(null)}><AdminTerminal settings={state.lab} onSettings={(lab) => patch({ lab })} onClose={() => setModal(null)} /></ModalPanel>}
    {modal === 'level' && waitingLevel && <ModalPanel title={`Dein ${waitingLevel === 'tennis' ? 'Tennis-' : 'BJJ-'}Niveau`} onClose={() => setModal(null)}>
      <LevelPicker sport={waitingLevel} current={state.levels[waitingLevel]} save={(level) => { patch({ levels: { ...state.levels, [waitingLevel]: level } }); setModal(null) }} />
    </ModalPanel>}
    {modal === 'reset' && <ModalPanel title="Demo zurücksetzen?" onClose={() => setModal(null)}>
      <p>Deine lokalen Demo-Daten werden entfernt und Sporty startet wieder beim Onboarding.</p>
      <button className="btn danger dialog-action" onClick={resetDemo}>Demo zurücksetzen</button>
    </ModalPanel>}
    <span className="sr-only" aria-live="polite">{state.defaultSport ? `${sportNames[state.defaultSport]} ist deine Startseite.` : ''}</span>
  </div>
}

const element = document.getElementById('root')
if (element) createRoot(element).render(<App />)
