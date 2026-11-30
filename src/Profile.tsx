import { useEffect, useState, type FormEvent } from 'react'
import { BadgeCheck, Camera, Check, ChevronRight, CircleHelp, Eye, EyeOff, Flag, MapPin, Medal, MessageCircle, Monitor, Moon, Settings2, Sun, Terminal, Trophy, UserRoundPen, X } from 'lucide-react'
import { SportyMark, type SportyIcon } from './Brand'
import { describeSport, type Sport } from './sports'
import './profile.css'

export type { Sport } from './sports'

export type LabSettings = {
  theme: 'light' | 'dark' | 'system'
  icon: SportyIcon
}

export const baseLab: LabSettings = { theme: 'system', icon: 'sporty' }

const appIcons = [
  { id: 'sporty', label: 'Standard' },
  { id: 'tennis', label: 'Tennis' },
  { id: 'bjj', label: 'BJJ' },
] satisfies ReadonlyArray<{ id: SportyIcon; label: string }>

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

const featuredBadges: Badge[] = [
  { id: 'first-match', title: 'Erstes Match', sport: 'tennis', note: 'Ein über Sporty vereinbartes Match abschließen.', source: 'Sporty · bestätigte Teilnahme', kind: 'sporty', Icon: Medal },
  { id: 'club-win', title: 'Vereinsmeisterschaft', sport: 'tennis', note: 'Eine Vereinsmeisterschaft im Einzel gewinnen.', source: 'Veranstalter · Ergebnisliste', kind: 'organizer', Icon: Trophy },
  { id: 'tennis-ranking', title: 'Top 1.500 im Einzel', sport: 'tennis', note: 'Eine offizielle Platzierung mit Saison und Kategorie belegen.', source: 'Offizielle Quelle · Rangliste', kind: 'official', Icon: Flag },
  { id: 'first-openmat', title: 'Erste Open Mat', sport: 'bjj', note: 'An einer über Sporty gefundenen Open Mat teilnehmen.', source: 'Sporty · bestätigte Teilnahme', kind: 'sporty', Icon: Medal },
  { id: 'bjj-podium', title: 'Turnierpodium', sport: 'bjj', note: 'In einer Gi- oder No-Gi-Klasse aufs Podium kommen.', source: 'Veranstalter · Ergebnisliste', kind: 'organizer', Icon: Trophy },
  { id: 'bjj-ranking', title: 'Top 10 der Division', sport: 'bjj', note: 'Eine offizielle Platzierung mit Division und Saison belegen.', source: 'Offizielle Quelle · Verbandsrangliste', kind: 'official', Icon: Flag },
]

function badgesForSport(sport: Sport): Badge[] {
  if (sport === 'tennis' || sport === 'bjj') return featuredBadges.filter(badge => badge.sport === sport)

  return [
    { id: `${sport}:first-event`, title: 'Erster Termin', sport, note: 'An einem über Sporty vereinbarten Termin teilnehmen.', source: 'Sporty · bestätigte Teilnahme', kind: 'sporty', Icon: Medal },
    { id: `${sport}:result`, title: 'Bestätigtes Ergebnis', sport, note: 'Ein Ergebnis durch einen Veranstalter bestätigen lassen.', source: 'Veranstalter · Ergebnisliste', kind: 'organizer', Icon: Trophy },
    { id: `${sport}:ranking`, title: 'Offizielle Platzierung', sport, note: 'Eine offizielle Platzierung mit Kategorie und Datum belegen.', source: 'Offizielle Quelle · Rangliste', kind: 'official', Icon: Flag },
  ]
}

const verificationLabels = {
  sporty: 'Sporty-Prüfung',
  organizer: 'Veranstalterbestätigung',
  official: 'Offizieller Quellenbeleg',
}

type VerificationRequest = { source: string; kind: Badge['kind'] }

const coreLevels = ['Anfänger', 'Intermediate', 'Fortgeschritten']
const levelsBySport: Partial<Record<Sport, string[]>> = {
  tennis: [...coreLevels, ...Array.from({ length: 25 }, (_, index) => `LK ${index + 1}`)],
  bjj: [...coreLevels, 'Weißgurt', 'Blaugurt', 'Lilagurt', 'Braungurt', 'Schwarzgurt'],
}

type ProfileProps = {
  sports: Sport[]
  focusSport?: Sport | null
  city?: string
  primary: Sport | null
  defaultSport: Sport | null
  settings: LabSettings
  levels: Partial<Record<Sport, string>>
  onSettings: (settings: LabSettings) => void
  onChooseSports?: () => void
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

export function Profile({ sports, focusSport, city, primary, defaultSport, settings, levels, onSettings, onChooseSports, onPrimary, onDefault, onLevel, onAdmin, onGuide, onMessage, onReset }: ProfileProps) {
  const [profile, setProfile] = useState(() => {
    const fallback = { ...initialProfile, city: city ?? initialProfile.city }
    return { ...fallback, ...readLocal(profileKey, fallback) }
  })
  const [draft, setDraft] = useState<PublicProfile | null>(null)
  const [imageStatus, setImageStatus] = useState('')
  const [savedStatus, setSavedStatus] = useState('')
  const [visibility, setVisibility] = useState(false)
  const [badgeSport, setBadgeSport] = useState<Sport | null>(() => primary ?? sports[0] ?? null)
  const [requests, setRequests] = useState(() => readLocal<Record<string, VerificationRequest>>(badgesKey, {}))
  const [verification, setVerification] = useState<Badge | null>(null)
  const [source, setSource] = useState('')
  useEffect(() => { writeLocal(profileKey, profile) }, [profile])
  useEffect(() => { writeLocal(badgesKey, requests) }, [requests])

  const selectedSports = sports.map(describeSport)
  const focused = focusSport && sports.includes(focusSport) ? describeSport(focusSport) : undefined
  const visibleSports = focused ? [focused] : selectedSports
  const activeBadgeSport = focused?.id ?? (badgeSport && sports.includes(badgeSport) ? badgeSport : sports[0])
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
          {visibleSports.map(({ id, label }) => <span key={id}><SportyMark sport={id} size={20} />{label}{profile.showLevels && levels[id] && <small>{levels[id]}</small>}</span>)}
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
        <div className="sp-profile-sectionhead"><h2>{focused ? `Mein Profil · ${focused.label}` : 'Meine Sportarten'}</h2>{onChooseSports && <button type="button" className="sp-profile-secondary" onClick={onChooseSports}>Sportarten bearbeiten</button>}</div>
        <div className="sp-profile-field-grid sp-profile-sport-levels">
          {visibleSports.map(({ id, label }) => {
            const level = levels[id] ?? ''
            const defaults = levelsBySport[id] ?? coreLevels
            const options = defaults.includes(level) || !level ? defaults : [level, ...defaults]
            return <label key={id}>{id === 'bjj' ? 'BJJ-Niveau oder Gürtel' : `${label}-Niveau`}<select value={level} onChange={event => onLevel(id, event.target.value)}><option value="">Niveau auswählen</option>{options.map(option => <option key={option}>{option}</option>)}</select></label>
          })}
          <label>Im Überblick priorisieren<select value={primary ?? ''} onChange={event => onPrimary(event.target.value || null)}><option value="">Gleich gewichten</option>{selectedSports.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>
          <label>Beim Öffnen anzeigen<select value={defaultSport ?? ''} onChange={event => onDefault(event.target.value || null)}><option value="">Gemeinsamer Überblick</option>{selectedSports.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>
        </div>
      </section>

      <section className="sp-profile-panel sp-profile-achievements">
        <div className="sp-profile-sectionhead"><h2>Erfolge</h2><span className="sp-profile-count">Beispiele</span></div>
        {profile.showBadges && activeBadgeSport ? <>
          {!focused && selectedSports.length > 1 && <label className="sp-profile-badge-filter">Sport für Erfolge<select value={activeBadgeSport} onChange={event => { setBadgeSport(event.target.value); setVerification(null) }}>{selectedSports.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>}
          <div className="sp-profile-badges">
            {badgesForSport(activeBadgeSport).map(badge => <button key={badge.id} type="button" className="sp-profile-badge" onClick={() => { setVerification(badge); setSource(requests[badge.id]?.source ?? '') }}>
              <span className="sp-profile-badge-icon"><badge.Icon size={24} strokeWidth={1.7} /></span><strong>{badge.title}</strong><small>{requests[badge.id] ? 'Anfrage vorgemerkt' : verificationLabels[badge.kind]}</small>
            </button>)}
          </div>
          {verification?.sport === activeBadgeSport && <form className="sp-profile-form sp-profile-verification" onSubmit={saveVerification}>
            <div className="sp-profile-sectionhead"><h3>{verification.title}</h3><button type="button" className="sp-profile-icon" aria-label="Verifizierung schließen" onClick={() => setVerification(null)}><X size={17} /></button></div>
            <p>{verification.note}</p><p className="sp-profile-source"><BadgeCheck size={17} />{verification.source}</p>
            <label>{verification.kind === 'official' ? 'Offizieller Quellenlink' : verification.kind === 'organizer' ? 'Veranstalter oder Ergebnislink' : 'Termin oder Teilnahme'}<input required type={verification.kind === 'official' ? 'url' : 'text'} maxLength={180} placeholder={verification.kind === 'official' ? 'https://…' : 'Beleg für die Prüfung'} value={source} onChange={event => setSource(event.target.value)} /></label>
            <small>{verification.kind === 'official' ? 'KI-gestützte Quellenprüfung · Demo. Der Link wird lokal für die Prüfung vorgemerkt.' : 'In der Demo wird die Anfrage auf diesem Gerät gespeichert.'}</small>
            <button className="sp-profile-primary" type="submit">Prüfung vormerken</button>
          </form>}
        </> : <p className="sp-profile-description">{profile.showBadges ? 'Wähle eine Sportart, um Beispiele zu sehen.' : 'Erfolge sind in der Profilansicht ausgeblendet.'}</p>}
      </section>

      <section className="sp-profile-panel">
        <div className="sp-profile-sectionhead"><h2>App-Einstellungen</h2></div>
        <div className="sp-profile-label">Darstellung</div>
        <div className="sp-profile-segment" aria-label="Darstellung">
          <button type="button" aria-pressed={settings.theme === 'light'} onClick={() => onSettings({ ...settings, theme: 'light' })}><Sun size={16} />Hell</button>
          <button type="button" aria-pressed={settings.theme === 'dark'} onClick={() => onSettings({ ...settings, theme: 'dark' })}><Moon size={15} />Dunkel</button>
          <button type="button" aria-pressed={settings.theme === 'system'} onClick={() => onSettings({ ...settings, theme: 'system' })}><Monitor size={16} />System</button>
        </div>
        <div className="sp-profile-label sp-profile-icon-label">Browser-Icon</div>
        <div className="sp-profile-icon-grid">
          {appIcons.map(({ id, label }) => <button key={id} type="button" aria-pressed={settings.icon === id} onClick={() => onSettings({ ...settings, icon: id })}><SportyMark sport={id} size={40} /><span>{label}</span></button>)}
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

export function AdminTerminal({ settings, onClose }: { settings: LabSettings; onClose: () => void }) {
  return (
    <div className="sp-admin">
      <section className="sp-admin-branding" aria-labelledby="sp-admin-icons-title">
        <div className="sp-profile-sectionhead"><h3 id="sp-admin-icons-title">Sporty-Icons</h3></div>
        <ul className="sp-admin-brand-grid">
          {appIcons.map(({ id, label }) => <li key={id} aria-current={settings.icon === id || undefined}>
            <SportyMark sport={id} size={58} /><strong>{label}</strong>{settings.icon === id && <small>Ausgewählt</small>}
          </li>)}
        </ul>
      </section>
      <button type="button" className="sp-profile-primary sp-admin-done" onClick={onClose}>Fertig</button>
    </div>
  )
}
