import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { ArrowUpRight, BadgeCheck, Camera, Check, ChevronRight, CircleHelp, Eye, EyeOff, Flag, Globe2, LayoutPanelTop, MapPin, Medal, MessageCircle, Monitor, Moon, Settings2, Smartphone, Sun, Terminal, Trophy, UserRoundPen, X } from 'lucide-react'
import './profile.css'

export type Sport = 'tennis' | 'bjj'

export type LabSettings = {
  mode: 'header' | 'navigation'
  theme: 'light' | 'dark' | 'system'
  icon: 'sporty' | Sport
  brand: 'motion' | 'court' | 'signal' | 'slash'
}

export const baseLab: LabSettings = { mode: 'header', theme: 'system', icon: 'sporty', brand: 'motion' }

const sportNames: Record<Sport, string> = { tennis: 'Tennis', bjj: 'BJJ' }
const allSports: Sport[] = ['tennis', 'bjj']
const brands = [
  { id: 'motion', name: 'Motion', description: 'Geschwungene Bahn mit Ballpunkt' },
  { id: 'court', name: 'Court', description: 'S als Spielfeldmarkierung' },
  { id: 'signal', name: 'Signal', description: 'Kompaktes S mit drei Punkten' },
  { id: 'slash', name: 'Slash', description: 'S aus zwei dynamischen Winkeln' },
] as const

export function SportyMark({ variant = 'motion', sport = 'sporty', size = 46 }: { variant?: LabSettings['brand']; sport?: 'sporty' | Sport; size?: number }) {
  return (
    <span aria-hidden="true" className={`sp-brandmark sp-brandmark--${variant} sp-brandmark--${sport}`} style={{ '--mark-size': `${size}px` } as CSSProperties}>
      <span className="sp-brandmark-art"><span className="sp-brandmark-letter">S</span><i /><i /><i /></span>
    </span>
  )
}

type PublicProfile = {
  name: string
  handle: string
  city: string
  bio: string
  avatar: string
  showCity: boolean
  showBio: boolean
  showLevels: boolean
  showBadges: boolean
}

const initialProfile: PublicProfile = {
  name: 'Alex Morgan',
  handle: 'alex.spielt',
  city: 'Berlin',
  bio: '',
  avatar: '',
  showCity: true,
  showBio: true,
  showLevels: true,
  showBadges: true,
}

const profileKey = 'sporty.profile.v1'
const badgesKey = 'sporty.badges.v1'

function readLocal<T,>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) as T : fallback
  } catch {
    return fallback
  }
}

function writeLocal(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* The preview stays editable when browser storage is unavailable. */ }
}

type Badge = { id: string; title: string; sport: Sport; note: string; source: string; kind: 'sporty' | 'organizer' | 'official'; Icon: typeof Trophy }

const badges: Badge[] = [
  { id: 'first-match', title: 'Erstes Match', sport: 'tennis', note: 'Ein über Sporty vereinbartes Match abschließen.', source: 'Sporty · bestätigte Teilnahme', kind: 'sporty', Icon: Medal },
  { id: 'club-win', title: 'Vereinsmeisterschaft', sport: 'tennis', note: 'Eine Vereinsmeisterschaft im Einzel gewinnen.', source: 'Veranstalter · Ergebnisliste', kind: 'organizer', Icon: Trophy },
  { id: 'tennis-ranking', title: 'Top 1.500 im Einzel', sport: 'tennis', note: 'Eine offizielle Platzierung mit Saison und Kategorie belegen.', source: 'Offizielle Quelle · Rangliste', kind: 'official', Icon: Flag },
  { id: 'first-openmat', title: 'Erste Open Mat', sport: 'bjj', note: 'An einer über Sporty gefundenen Open Mat teilnehmen.', source: 'Sporty · bestätigte Teilnahme', kind: 'sporty', Icon: Medal },
  { id: 'bjj-podium', title: 'Turnierpodium', sport: 'bjj', note: 'In einer Gi- oder No-Gi-Klasse aufs Podium kommen.', source: 'Veranstalter · Ergebnisliste', kind: 'organizer', Icon: Trophy },
  { id: 'bjj-ranking', title: 'Top 10 der Division', sport: 'bjj', note: 'Eine offizielle Platzierung mit Division und Saison belegen.', source: 'Offizielle Quelle · Verbandsrangliste', kind: 'official', Icon: Flag },
]

const verificationLabels = {
  sporty: 'Sporty-Prüfung',
  organizer: 'Veranstalterbestätigung',
  official: 'Offizieller Quellenbeleg',
}

type VerificationRequest = { source: string; kind: Badge['kind'] }

const coreLevels = ['Anfänger', 'Intermediate', 'Fortgeschritten']
const levelsBySport: Record<Sport, string[]> = {
  tennis: [...coreLevels, ...Array.from({ length: 25 }, (_, index) => `LK ${index + 1}`)],
  bjj: [...coreLevels, 'Weißgurt', 'Blaugurt', 'Lilagurt', 'Braungurt', 'Schwarzgurt'],
}

type ProfileProps = {
  sports: Sport[]
  city?: string
  primary: Sport | null
  defaultSport: Sport | null
  settings: LabSettings
  levels: Partial<Record<Sport, string>>
  onSettings: (settings: LabSettings) => void
  onSports: (sports: Sport[]) => void
  onPrimary: (sport: Sport | null) => void
  onDefault: (sport: Sport | null) => void
  onLevel: (sport: Sport, level: string) => void
  onAdmin: () => void
  onGuide: () => void
  onMessage: () => void
  onReset: () => void
}

const visibilityOptions = [
  ['showCity', 'Stadt'],
  ['showBio', 'Über mich'],
  ['showLevels', 'Spielniveau und Gürtel'],
  ['showBadges', 'Erfolge'],
] as const

export function Profile({ sports, city, primary, defaultSport, settings, levels, onSettings, onSports, onPrimary, onDefault, onLevel, onAdmin, onGuide, onMessage, onReset }: ProfileProps) {
  const [profile, setProfile] = useState(() => {
    const fallback = { ...initialProfile, city: city ?? initialProfile.city }
    return { ...fallback, ...readLocal(profileKey, fallback) }
  })
  const [draft, setDraft] = useState<PublicProfile | null>(null)
  const [imageStatus, setImageStatus] = useState('')
  const [savedStatus, setSavedStatus] = useState('')
  const [visibility, setVisibility] = useState(false)
  const [badgeSport, setBadgeSport] = useState<Sport>(() => primary ?? sports[0] ?? 'tennis')
  const [requests, setRequests] = useState(() => readLocal<Record<string, VerificationRequest>>(badgesKey, {}))
  const [verification, setVerification] = useState<Badge | null>(null)
  const [source, setSource] = useState('')
  useEffect(() => { writeLocal(profileKey, profile) }, [profile])
  useEffect(() => { writeLocal(badgesKey, requests) }, [requests])

  const initials = profile.name.trim().split(/\s+/u).slice(0, 2).map(word => word[0]?.toUpperCase()).join('') || 'S'

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    const handle = draft.handle.trim().replace(/^@+/u, '')
    setProfile({ ...draft, name: draft.name.trim() || initialProfile.name, handle: handle || initialProfile.handle, city: draft.city.trim(), bio: draft.bio.trim() })
    setDraft(null)
    setSavedStatus('Profil gespeichert.')
  }

  function updatePhoto(file: File | undefined) {
    if (!file) return
    setImageStatus('')
    if (!file.type.startsWith('image/')) {
      setImageStatus('Wähle ein Bildformat wie JPEG oder PNG.')
      return
    }
    const image = new Image()
    const objectUrl = URL.createObjectURL(file)
    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 256
      const context = canvas.getContext('2d')
      if (!context) return
      const side = Math.min(image.naturalWidth, image.naturalHeight)
      context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256)
      const avatar = canvas.toDataURL('image/jpeg', 0.78)
      setDraft(current => current ? { ...current, avatar } : current)
      setImageStatus('Profilfoto übernommen.')
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      setImageStatus('Das Bild konnte nicht geöffnet werden.')
    }
    image.src = objectUrl
  }

  function saveVerification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!verification || !source.trim()) return
    setRequests({ ...requests, [verification.id]: { source: source.trim(), kind: verification.kind } })
    setVerification(null)
    setSource('')
  }

  return (
    <div className="sp-profile">
      <section className="sp-profile-hero">
        <div className="sp-profile-avatar">{profile.avatar ? <img src={profile.avatar} alt="" /> : initials}</div>
        <div className="sp-profile-identity">
          <h1>{profile.name}</h1>
          <p>@{profile.handle}</p>
          {profile.showCity && profile.city && <span><MapPin size={13} />{profile.city}</span>}
        </div>
        <button type="button" className="sp-profile-icon" aria-label="Profil bearbeiten" onClick={() => { setDraft(profile); setImageStatus(''); setSavedStatus('') }}><UserRoundPen size={20} /></button>
        {profile.showBio && profile.bio && <p className="sp-profile-bio">{profile.bio}</p>}
        <div className="sp-profile-sportchips">
          {sports.map(sport => <span key={sport}><SportyMark sport={sport} size={20} />{sportNames[sport]}{profile.showLevels && levels[sport] && <small>{levels[sport]}</small>}</span>)}
        </div>
      </section>

      {savedStatus && <p className="sp-profile-status" role="status"><Check size={15} />{savedStatus}</p>}
      {draft && <form className="sp-profile-panel sp-profile-form" onSubmit={saveProfile}>
        <div className="sp-profile-sectionhead"><h2>Profil bearbeiten</h2><button type="button" className="sp-profile-icon" aria-label="Bearbeiten schließen" onClick={() => setDraft(null)}><X size={19} /></button></div>
        <div className="sp-profile-avatar-edit">
          <label className="sp-profile-secondary sp-profile-photo"><Camera size={16} />Profilfoto wählen<input type="file" accept="image/*" onChange={event => updatePhoto(event.target.files?.[0])} /></label>
          {draft.avatar && <button type="button" className="sp-profile-quiet" onClick={() => setDraft({ ...draft, avatar: '' })}>Foto entfernen</button>}
          {imageStatus && <small role="status">{imageStatus}</small>}
        </div>
        <div className="sp-profile-field-grid">
          <label>Anzeigename<input required maxLength={36} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
          <label>Nutzername<input required maxLength={26} value={draft.handle} onChange={event => setDraft({ ...draft, handle: event.target.value })} /></label>
        </div>
        <label>Stadt<input maxLength={38} value={draft.city} onChange={event => setDraft({ ...draft, city: event.target.value })} /></label>
        <label>Über mich <small>optional</small><textarea maxLength={160} rows={3} value={draft.bio} placeholder="Was treibt dich beim Sport an?" onChange={event => setDraft({ ...draft, bio: event.target.value })} /></label>
        <button className="sp-profile-primary" type="submit">Profil speichern</button>
      </form>}

      <section className="sp-profile-panel">
        <div className="sp-profile-sectionhead"><h2>Meine Sportarten</h2></div>
        <div className="sp-profile-sport-grid">
          {allSports.map(sport => (
            <button key={sport} type="button" className="sp-profile-sport-toggle" aria-pressed={sports.includes(sport)} disabled={sports.length === 1 && sports[0] === sport} onClick={() => onSports(sports.includes(sport) ? sports.filter(item => item !== sport) : [...sports, sport])}>
              <SportyMark sport={sport} size={29} /><span>{sportNames[sport]}</span>{sports.includes(sport) && <Check size={15} />}
            </button>
          ))}
        </div>
        <div className="sp-profile-field-grid sp-profile-sport-levels">
          {sports.map(sport => {
            const level = levels[sport] ?? ''
            const options = levelsBySport[sport].includes(level) || !level ? levelsBySport[sport] : [level, ...levelsBySport[sport]]
            return <label key={sport}>{sport === 'tennis' ? 'Tennis-Niveau' : 'BJJ-Niveau oder Gürtel'}<select value={level} onChange={event => onLevel(sport, event.target.value)}><option value="">Niveau auswählen</option>{options.map(option => <option key={option}>{option}</option>)}</select></label>
          })}
          <label>Im Überblick priorisieren<select value={primary ?? ''} onChange={event => onPrimary(event.target.value as Sport || null)}><option value="">Gleich gewichten</option>{sports.map(sport => <option key={sport} value={sport}>{sportNames[sport]}</option>)}</select></label>
          <label>Beim Öffnen anzeigen<select value={defaultSport ?? ''} onChange={event => onDefault(event.target.value as Sport || null)}><option value="">Gemeinsamer Überblick</option>{sports.map(sport => <option key={sport} value={sport}>{sportNames[sport]}</option>)}</select></label>
        </div>
      </section>

      <section className="sp-profile-panel sp-profile-achievements">
        <div className="sp-profile-sectionhead"><h2>Erfolge</h2><span className="sp-profile-count">Beispiele</span></div>
        {profile.showBadges ? <>
          <div className="sp-profile-segment" aria-label="Sport für Erfolge">
            {allSports.map(sport => <button key={sport} type="button" aria-pressed={badgeSport === sport} onClick={() => { setBadgeSport(sport); setVerification(null) }}>{sportNames[sport]}</button>)}
          </div>
          <div className="sp-profile-badges">
            {badges.filter(badge => badge.sport === badgeSport).map(badge => <button key={badge.id} type="button" className={`sp-profile-badge sp-profile-badge--${badge.sport}`} onClick={() => { setVerification(badge); setSource(requests[badge.id]?.source ?? '') }}>
              <span className="sp-profile-badge-icon"><badge.Icon size={24} strokeWidth={1.7} /></span><strong>{badge.title}</strong><small>{requests[badge.id] ? 'Anfrage vorgemerkt' : verificationLabels[badge.kind]}</small>
            </button>)}
          </div>
          {verification && <form className="sp-profile-form sp-profile-verification" onSubmit={saveVerification}>
            <div className="sp-profile-sectionhead"><h3>{verification.title}</h3><button type="button" className="sp-profile-icon" aria-label="Verifizierung schließen" onClick={() => setVerification(null)}><X size={17} /></button></div>
            <p>{verification.note}</p><p className="sp-profile-source"><BadgeCheck size={17} />{verification.source}</p>
            <label>{verification.kind === 'official' ? 'Offizieller Quellenlink' : verification.kind === 'organizer' ? 'Veranstalter oder Ergebnislink' : 'Termin oder Teilnahme'}<input required type={verification.kind === 'official' ? 'url' : 'text'} maxLength={180} placeholder={verification.kind === 'official' ? 'https://…' : 'Beleg für die Prüfung'} value={source} onChange={event => setSource(event.target.value)} /></label>
            <small>{verification.kind === 'official' ? 'KI-gestützte Quellenprüfung · Demo. Der Link wird lokal für die Prüfung vorgemerkt.' : 'In der Demo wird die Anfrage auf diesem Gerät gespeichert.'}</small>
            <button className="sp-profile-primary" type="submit">Prüfung vormerken</button>
          </form>}
        </> : <p className="sp-profile-description">Erfolge sind in der Profilansicht ausgeblendet.</p>}
      </section>

      <section className="sp-profile-panel">
        <div className="sp-profile-sectionhead"><h2>App-Einstellungen</h2></div>
        <div className="sp-profile-label">Darstellung</div>
        <div className="sp-profile-segment" aria-label="Darstellung">
          <button type="button" aria-pressed={settings.theme === 'light'} onClick={() => onSettings({ ...settings, theme: 'light' })}><Sun size={16} />Hell</button>
          <button type="button" aria-pressed={settings.theme === 'dark'} onClick={() => onSettings({ ...settings, theme: 'dark' })}><Moon size={15} />Dunkel</button>
          <button type="button" aria-pressed={settings.theme === 'system'} onClick={() => onSettings({ ...settings, theme: 'system' })}><Monitor size={16} />System</button>
        </div>
        <div className="sp-profile-label sp-profile-icon-label">App-Icon <small>Vorschau</small></div>
        <div className="sp-profile-icon-grid">
          {(['sporty', ...allSports] as const).map(icon => <button key={icon} type="button" aria-pressed={settings.icon === icon} onClick={() => onSettings({ ...settings, icon })}><SportyMark variant={settings.brand} sport={icon} size={40} /><span>{icon === 'sporty' ? 'Sporty' : sportNames[icon]}</span></button>)}
        </div>
        <div className="sp-profile-rows">
          <button type="button" onClick={() => setVisibility(!visibility)} aria-expanded={visibility}><Eye size={17} /><span>Profilsichtbarkeit</span><ChevronRight size={17} /></button>
          {visibility && <div className="sp-profile-visibility"><p>Name, Nutzername und gewählte Sportarten sind im Demo-Profil sichtbar. Die übrigen Angaben lassen sich einzeln ausblenden.</p>{visibilityOptions.map(([key, label]) => <label key={key}>{profile[key] ? <Eye size={15} /> : <EyeOff size={15} />}<span>{label}</span><input type="checkbox" role="switch" checked={profile[key]} onChange={event => setProfile({ ...profile, [key]: event.target.checked })} /></label>)}</div>}
          <button type="button" onClick={onMessage}><MessageCircle size={17} /><span>Nachrichten</span><ChevronRight size={17} /></button>
          <button type="button" onClick={onGuide}><CircleHelp size={17} /><span>Kurzanleitung</span><ChevronRight size={17} /></button>
          <button type="button" onClick={onAdmin}><Terminal size={17} /><span>Admin-Terminal</span><ChevronRight size={17} /></button>
          <button type="button" onClick={onReset}><Settings2 size={17} /><span>Demo neu starten</span><ChevronRight size={17} /></button>
        </div>
      </section>
    </div>
  )
}

export function AdminTerminal({ settings, onSettings, onClose }: { settings: LabSettings; onSettings: (settings: LabSettings) => void; onClose: () => void }) {
  const [command, setCommand] = useState('')
  const [status, setStatus] = useState('')

  function changeMode(mode: LabSettings['mode']) {
    onSettings({ ...settings, mode })
    setStatus(mode === 'header' ? 'Sportwechsel: Startseite.' : 'Sportwechsel: untere Navigation.')
  }

  function runCommand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    switch (command.trim().toLowerCase()) {
      case 'layout header':
        changeMode('header')
        break
      case 'layout navigation':
        changeMode('navigation')
        break
      case 'help':
        setStatus('Befehle: layout header, layout navigation, help')
        break
      default:
        setStatus('Unbekannter Befehl. Mit help siehst du die verfügbaren Befehle.')
    }
    setCommand('')
  }

  return (
    <div className="sp-admin">
      <section className="sp-admin-terminal" aria-label="Sportwechsel umstellen">
        <div className="sp-admin-terminal-top"><Terminal size={17} /><strong>Sportwechsel</strong><span>● Lokal</span></div>
        <div className="sp-admin-layouts">
          <button type="button" aria-pressed={settings.mode === 'header'} onClick={() => changeMode('header')}><LayoutPanelTop size={19} /><span>Startseite</span>{settings.mode === 'header' && <Check size={15} />}</button>
          <button type="button" aria-pressed={settings.mode === 'navigation'} onClick={() => changeMode('navigation')}><Smartphone size={19} /><span>Navigation</span>{settings.mode === 'navigation' && <Check size={15} />}</button>
        </div>
        <form className="sp-admin-command" onSubmit={runCommand}><span aria-hidden="true">›</span><input aria-label="Terminalbefehl" placeholder="help" value={command} onChange={event => setCommand(event.target.value)} /><button type="submit" disabled={!command.trim()}>Ausführen</button></form>
        {status && <p className="sp-admin-status" role="status">{status}</p>}
      </section>
      <section className="sp-admin-branding">
        <div className="sp-profile-sectionhead"><h3>Logo-Entwürfe</h3></div>
        <div className="sp-admin-brand-grid">
          {brands.map(brand => <button key={brand.id} type="button" aria-pressed={settings.brand === brand.id} onClick={() => onSettings({ ...settings, brand: brand.id })}>
            <SportyMark variant={brand.id} size={45} /><span><strong>{brand.name}</strong><small>{brand.description}</small></span>{settings.brand === brand.id && <Check size={15} />}
          </button>)}
        </div>
        <div className="sp-admin-family"><Globe2 size={16} /><span>Sport-Icons</span><SportyMark variant={settings.brand} sport="tennis" size={30} /><SportyMark variant={settings.brand} sport="bjj" size={30} /></div>
        <details className="sp-admin-logo-sheet"><summary>Grafische Entwürfe vergleichen</summary><img src="/images/sporty-logo-ideen.webp" alt="Grafische Sporty-Logoentwürfe und Varianten für Sporty, Tennis und BJJ" loading="lazy" /></details>
      </section>
      <button type="button" className="sp-profile-primary sp-admin-done" onClick={onClose}>In der App ansehen<ArrowUpRight size={16} /></button>
    </div>
  )
}
