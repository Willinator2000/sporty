import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, BadgeCheck, Camera, Check, ChevronLeft, ChevronRight, CircleHelp, ExternalLink, Eye, EyeOff, Grid3X3, Link2, MapPin, MessageCircle, Monitor, Moon, Printer, Settings2, Sun, Terminal, Trophy, X } from 'lucide-react'
import { SportyMark, type SportyIcon } from './Brand'
import { SportIcon, hasCustomSportIcon } from './SportIcon'
import { describeSport, type Sport } from './sports'
import { coreSportLevels, getSportPresentation, sportRank } from './sportPersonalization'
import { TrophyImage, TrophyViewer } from './TrophyViewer'
import type { TrophyFinish, TrophyShape } from './trophyScene'
import { api, errorMessage, type Dashboard } from '../pilot/src/data'
import { communityProfilePath, communityRequest, saveCommunityProfile, type CommunityProfilePage, type CommunityViewer, type SharedPost } from './communityApi'
import {
  competitionsForSport,
  editionForYear,
  HISTORICAL_MAX_YEAR,
  HISTORICAL_MIN_YEAR,
  historicalSports,
  officialTrophies,
  type CoreTrophySport,
  type EditionStatus,
  type HistoricalCompetition,
  type HistoricalEdition,
} from './officialTrophies'
import {
  evaluateUserMilestones,
  loadMilestoneRecords,
  readUserActivitySnapshot,
  resolveMilestoneScope,
  saveMilestoneRecords,
  type EvaluatedMilestone,
  type MilestoneCategory,
  type PersistedMilestoneRecord,
} from './userMilestones'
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

type LocalProfile = {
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

const initialProfile: LocalProfile = {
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

type Badge = {
  id: string
  title: string
  sport: Sport
  note: string
  source: string
  kind: 'sporty' | 'organizer' | 'official'
  shape: TrophyShape
  original?: { name: string; division: string; reference: string }
  result?: { event: string; athlete: string; division: string; url: string }
}

const featuredBadges: Badge[] = [
  ...officialTrophies.map((trophy): Badge => ({
    id: trophy.id, title: trophy.title, sport: trophy.sport, kind: 'official', shape: trophy.shape, source: trophy.source,
    note: `Bestätigter Titelgewinn · ${trophy.division}.`,
    original: { name: trophy.original, division: trophy.division, reference: trophy.reference },
  })),
  {
    id: 'atp-finals-2025', title: 'ATP Finals 2025', sport: 'tennis', kind: 'official', shape: 'atp-finals', source: 'ATP Tour',
    original: { name: 'Nitto ATP Finals Trophy', division: 'Herren-Einzel', reference: 'https://www.atptour.com/en/news/nitto-extension-november-2025' },
    note: 'Titel im Herren-Einzel bei den Nitto ATP Finals 2025 in Turin.',
    result: { event: 'Nitto ATP Finals 2025', athlete: 'Jannik Sinner', division: 'Herren-Einzel · Turin', url: 'https://www.atptour.com/en/news/nitto-atp-finals-2025-results' },
  },
  { id: 'tennis-ranking', title: 'Top 1.500 im Einzel', sport: 'tennis', note: 'Eine offizielle Platzierung mit Saison und Kategorie belegen.', source: 'Offizielle Rangliste', kind: 'official', shape: 'shield' },
  { id: 'first-match', title: 'Erstes Match', sport: 'tennis', note: 'Ein über Sporty vereinbartes Match abschließen.', source: 'Bestätigte Sporty-Teilnahme', kind: 'sporty', shape: 'medal' },
  { id: 'club-win', title: 'Vereinsmeisterschaft', sport: 'tennis', note: 'Eine Vereinsmeisterschaft im Einzel gewinnen.', source: 'Ergebnisliste des Veranstalters', kind: 'organizer', shape: 'cup' },
  {
    id: 'ibjjf-pans-gi-2026', title: 'IBJJF Pan 2026', sport: 'bjj', kind: 'official', shape: 'pan-medal', source: 'IBJJF',
    original: { name: 'Pan Jiu-Jitsu Championship · Goldmedaille', division: 'Gi', reference: 'https://ibjjf.com/news/2026-pans-black-belt-male-champions' },
    note: 'Pan IBJJF Jiu-Jitsu Championship 2026 im Gi. Die IBJJF veröffentlicht die Ergebnisse je Division.',
    result: { event: 'Pan IBJJF Jiu-Jitsu Championship 2026', athlete: 'Nolan Patrick Braga Stuart', division: 'Gi · Erwachsene · Herren · Schwarzgurt · Superschwer', url: 'https://ibjjf.com/events/3061/results' },
  },
  { id: 'bjj-podium', title: 'Turnierpodium', sport: 'bjj', note: 'In einer Gi- oder No-Gi-Klasse aufs Podium kommen.', source: 'Ergebnisliste des Veranstalters', kind: 'organizer', shape: 'cup' },
  { id: 'first-openmat', title: 'Erste Open Mat', sport: 'bjj', note: 'An einer über Sporty gefundenen Open Mat teilnehmen.', source: 'Bestätigte Sporty-Teilnahme', kind: 'sporty', shape: 'medal' },
  { id: 'bjj-ranking', title: 'Top 10 der Division', sport: 'bjj', note: 'Eine offizielle Platzierung mit Division und Saison belegen.', source: 'Verbandsrangliste', kind: 'official', shape: 'shield' },
]

function badgesForSport(sport: Sport): Badge[] {
  const featured = featuredBadges.filter(badge => badge.sport === sport)
  if (sport === 'tennis' || sport === 'bjj') return featured

  return [
    ...featured,
    { id: `${sport}:first-event`, title: 'Erster Termin', sport, note: 'An einem über Sporty vereinbarten Termin teilnehmen.', source: 'Bestätigte Sporty-Teilnahme', kind: 'sporty', shape: 'medal' },
    { id: `${sport}:result`, title: 'Bestätigtes Ergebnis', sport, note: 'Ein Ergebnis durch einen Veranstalter bestätigen lassen.', source: 'Ergebnisliste des Veranstalters', kind: 'organizer', shape: 'cup' },
    { id: `${sport}:ranking`, title: 'Offizielle Platzierung', sport, note: 'Eine offizielle Platzierung mit Kategorie und Datum belegen.', source: 'Offizielle Rangliste', kind: 'official', shape: 'shield' },
  ]
}

const verificationLabels = {
  sporty: 'Teilnahme',
  organizer: 'Wettkampf',
  official: 'Rangliste',
}

type VerificationRequest = { source: string; kind: Badge['kind'] }
type ClaimStatus = 'pending' | 'approved' | 'rejected'
type Claim = { id: string; badgeId: string; source: string; status: ClaimStatus; createdAt: string; displayName?: string }
type Achievements = { claims: Claim[]; showcase: string[]; reviewer: boolean; submissions?: Claim[] }

const claimLabels = {
  pending: 'Nachweis in Prüfung',
  approved: 'Persönliche Trophäe bestätigt',
  rejected: 'Nachweis abgelehnt',
} satisfies Record<ClaimStatus, string>

function proofUrl(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch { /* An invalid URL cannot be used as evidence. */ }
}

function badgeById(badgeId: string) {
  const featured = featuredBadges.find(badge => badge.id === badgeId)
  if (featured) return featured
  const sport = badgeId.slice(0, badgeId.lastIndexOf(':'))
  return badgesForSport(sport).find(entry => entry.id === badgeId)
}

function titleForClaim(badgeId: string) {
  const badge = badgeById(badgeId)
  return badge ? `${badge.title} · ${describeSport(badge.sport).label}` : badgeId
}

function TrophyDetails({ badge, draft, claim, mode, claimsPending, claimsError, onRefresh, onSave, onFindAccount, onClose }: {
  badge: Badge
  draft?: VerificationRequest
  claim?: Claim
  mode: 'local' | 'guest' | 'account' | 'public'
  claimsPending?: boolean
  claimsError?: string
  onRefresh?: () => void
  onSave?: (source: string) => void | Promise<void>
  onFindAccount?: () => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [editing, setEditing] = useState(false)
  const [source, setSource] = useState(claim?.source ?? draft?.source ?? '')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const requiresUrl = badge.kind === 'official' || mode === 'account'

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const opener = document.activeElement
    element.showModal()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = event.currentTarget.elements.namedItem('proof')
    if (!(input instanceof HTMLInputElement) || !source.trim() || busy) return
    if (requiresUrl && !proofUrl(source.trim())) {
      input.setCustomValidity('Gib einen gültigen Link mit https:// ein.')
      input.reportValidity()
      return
    }
    setBusy(true)
    setProblem('')
    try {
      await onSave?.(source.trim())
      setEditing(false)
      setSaved(true)
    } catch (reason) {
      setProblem(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="sp-trophy-dialog"
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
    >
      <header className="sp-trophy-header">
        <div><p>{describeSport(badge.sport).label}{badge.original && ` · ${badge.original.division}`}</p><h2 id={titleId}>{badge.title}</h2></div>
        <button type="button" className="sp-profile-icon" aria-label="Trophäe schließen" onClick={onClose} autoFocus><X size={20} /></button>
      </header>
      <TrophyViewer shape={badge.shape} title={badge.title} />
      <div className="sp-trophy-details">
        {badge.original && <section className="sp-trophy-result" aria-label="Originaltrophäe">
          <h3>{badge.original.name}</h3>
          <p>Digitales Modell nach dem Original</p>
          <a href={badge.original.reference} target="_blank" rel="noreferrer">Vorlage bei {badge.source}<ExternalLink size={15} aria-hidden="true" /></a>
        </section>}
        {mode !== 'public' && (badge.result ? <section className="sp-trophy-result" aria-label="Offizielles Ergebnis">
          <div className="sp-trophy-source"><BadgeCheck size={18} /><h3>Offizielles Ergebnis</h3></div>
          <strong>{badge.result.athlete}</strong>
          <p>{badge.result.event} · {badge.result.division}</p>
          <a href={badge.result.url} target="_blank" rel="noreferrer">Ergebnis bei {badge.source}<ExternalLink size={15} aria-hidden="true" /></a>
        </section> : <section className="sp-trophy-result" aria-label="Voraussetzungen">
          <h3>Voraussetzungen</h3><p>{badge.note}</p><p>{badge.source}</p>
        </section>)}
        {mode !== 'public' && <section className="sp-trophy-proof" aria-label="Persönlicher Nachweis">
          <h3>Persönlicher Nachweis</h3>
          {claim && <p className="sp-trophy-claim-state" data-claim={claim.status}>
            {claim.status === 'approved' && <BadgeCheck size={17} />}{claimLabels[claim.status]}
          </p>}
          {mode === 'guest' ? <>
            <p>Melde dich an, um einen Nachweis zur Prüfung einzureichen.</p>
            <button type="button" className="sp-profile-secondary" onClick={onFindAccount}>Zum Sporty-Konto</button>
          </> : mode === 'account' && claimsPending ? <p role="status">Prüfstatus wird geladen …</p>
            : mode === 'account' && claimsError ? <>
            <p className="sp-trophy-error" role="alert">{claimsError}</p>
            <button type="button" className="sp-profile-secondary" onClick={onRefresh}>Erneut versuchen</button>
          </> : editing ? <form className="sp-profile-form" onSubmit={event => void save(event)}>
            <label>{requiresUrl ? 'Link zum Nachweis' : badge.kind === 'organizer' ? 'Veranstalter oder Ergebnislink' : 'Termin oder Teilnahme'}
              <input name="proof" required type={requiresUrl ? 'url' : 'text'} maxLength={mode === 'account' ? 1600 : 180}
                value={source} onChange={event => { event.target.setCustomValidity(''); setSource(event.target.value) }} disabled={busy} />
            </label>
            <p>{mode === 'account' ? 'Gib eine Quelle an, in der dein Ergebnis oder deine Teilnahme nachvollziehbar ist.' : 'Der Entwurf bleibt auf diesem Gerät.'}</p>
            {problem && <p className="sp-trophy-error" role="alert">{problem}</p>}
            <div className="sp-trophy-form-actions">
              <button type="submit" className="sp-profile-primary" disabled={busy}>{busy ? 'Wird gespeichert …' : mode === 'account' ? 'Nachweis einreichen' : 'Entwurf speichern'}</button>
              <button type="button" className="sp-profile-secondary" disabled={busy} onClick={() => setEditing(false)}>Abbrechen</button>
            </div>
          </form> : mode === 'local' || !claim || claim.status === 'rejected' ? <>
            {mode === 'local' && <p>{draft ? 'Entwurf auf diesem Gerät gespeichert.' : 'Eigene Belege kannst du als Entwurf speichern.'}</p>}
            <button type="button" className="sp-profile-secondary" onClick={() => { setEditing(true); setSaved(false); setProblem('') }}>
              {mode === 'account' ? claim ? 'Neuen Nachweis einreichen' : 'Nachweis einreichen' : draft ? 'Entwurf bearbeiten' : 'Nachweis vorbereiten'}
            </button>
          </> : null}
          {saved && <span className="sr-only" role="status">{mode === 'account' ? 'Nachweis zur Prüfung eingereicht.' : 'Nachweisentwurf gespeichert.'}</span>}
        </section>}
      </div>
    </dialog>
  )
}

const milestoneCategoryLabels: Record<MilestoneCategory, string> = {
  medal: 'Medaille',
  trophy: 'Trophäe',
  certificate: 'Zertifikat',
}

const milestoneFilterOptions: ReadonlyArray<{ value: 'all' | MilestoneCategory; label: string }> = [
  { value: 'all', label: 'Alle' },
  { value: 'medal', label: 'Medaillen' },
  { value: 'trophy', label: 'Trophäen' },
  { value: 'certificate', label: 'Zertifikate' },
]

const finishLabels: Record<TrophyFinish, string> = {
  chrome: 'Spiegelchrom',
  gold: '18k Gold',
  silver: 'Sterlingsilber',
  bronze: 'Bronze',
  platinum: 'Platin',
  'rose-gold': 'Roségold',
  'chrome-gold': 'Chrom & Gold',
}

const coreSportLabels: Record<CoreTrophySport, string> = {
  tennis: 'Tennis',
  bjj: 'BJJ',
  fussball: 'Fußball',
  laufen: 'Laufen',
  basketball: 'Basketball',
}

const editionStatusLabels: Record<EditionStatus, string> = {
  awarded: 'Vergeben',
  cancelled: 'Abgesagt',
  'no-edition': 'Keine Austragung',
  pending: 'Offen',
  unverified: 'Nicht verifiziert',
}

const historicalYears: readonly number[] = Array.from(
  { length: HISTORICAL_MAX_YEAR - HISTORICAL_MIN_YEAR + 1 },
  (_, index) => HISTORICAL_MAX_YEAR - index,
)

const germanDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

function formatGermanDate(iso?: string): string {
  if (!iso) return ''
  const parsed = new Date(iso)
  return Number.isNaN(parsed.getTime()) ? '' : germanDateFormatter.format(parsed)
}

function isCoreHistorySport(sport: Sport | null | undefined): sport is CoreTrophySport {
  return sport === 'tennis' || sport === 'bjj' || sport === 'fussball' || sport === 'laufen' || sport === 'basketball'
}

function editionFallbackNote(status: EditionStatus): string {
  switch (status) {
    case 'cancelled':
      return 'Diese Ausgabe wurde abgesagt.'
    case 'no-edition':
      return 'In diesem Jahr fand keine Austragung statt.'
    case 'pending':
      return 'Diese Ausgabe ist noch offen.'
    case 'unverified':
      return 'Für dieses Jahr liegt noch kein verifizierter offizieller Eintrag vor.'
    case 'awarded':
    default:
      return ''
  }
}

function MilestoneDetails({ milestone, onClose }: {
  milestone: EvaluatedMilestone
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const opener = document.activeElement
    element.showModal()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])

  const earnedDate = formatGermanDate(milestone.earnedAt)
  const plaqueLines = milestone.category === 'certificate'
    ? [
        milestone.title.toUpperCase(),
        milestone.recipientName.toUpperCase(),
        milestone.sportLabel.toUpperCase(),
        milestone.unlocked && earnedDate ? earnedDate : 'IN ARBEIT',
      ]
    : ['SPORTY', milestone.title.toUpperCase()]

  return (
    <dialog
      ref={dialog}
      className="sp-trophy-dialog sp-milestone-dialog"
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
    >
      <header className="sp-trophy-header sp-no-print">
        <div>
          <p>{milestoneCategoryLabels[milestone.category]} · {finishLabels[milestone.finish]}</p>
          <h2 id={titleId}>{milestone.title}</h2>
        </div>
        <button type="button" className="sp-profile-icon" aria-label="Auszeichnung schließen" onClick={onClose} autoFocus>
          <X size={20} />
        </button>
      </header>
      <div className="sp-no-print">
        <TrophyViewer shape={milestone.shape} finish={milestone.finish} title={milestone.title} plaqueLines={plaqueLines} />
      </div>
      <div className="sp-trophy-details">
        <section className="sp-trophy-result sp-no-print" aria-label="Status der Auszeichnung">
          {milestone.unlocked ? (
            <>
              <p className="sp-trophy-claim-state">
                <BadgeCheck size={17} aria-hidden="true" />
                Freigeschaltet{earnedDate ? ` am ${earnedDate}` : ''}
              </p>
              <p>{milestone.subtitle}</p>
            </>
          ) : (
            <>
              <h3>Noch nicht freigeschaltet</h3>
              <p>{milestone.subtitle}</p>
              <div className="sp-milestone-progress sp-milestone-progress--detail" aria-hidden="true">
                <span style={{ width: `${Math.min(100, Math.round((milestone.current / milestone.target) * 100))}%` }} />
              </div>
              <p><strong>Fortschritt:</strong> {milestone.current} / {milestone.target} {milestone.unitLabel}</p>
              <p><strong>Freischaltung:</strong> {milestone.unlockAction}</p>
            </>
          )}
        </section>

        {milestone.category === 'certificate' && (
          <section className="sp-certificate-print-sheet" data-finish={milestone.finish} aria-label="Sporty-Zertifikat">
            <div className="sp-certificate-sheet-head">
              <span>SPORTY URKUNDE</span>
              <small>{milestone.unlocked ? 'VERLIEHEN' : 'VORSCHAU'}</small>
            </div>
            <h3>{milestone.title}</h3>
            <dl className="sp-certificate-meta">
              <div><dt>Empfänger</dt><dd>{milestone.recipientName}</dd></div>
              <div><dt>Sportart</dt><dd>{milestone.sportLabel}</dd></div>
              <div>
                <dt>Status / Datum</dt>
                <dd>
                  {milestone.unlocked
                    ? (earnedDate ? `Freigeschaltet am ${earnedDate}` : 'Freigeschaltet')
                    : `In Arbeit (${milestone.current} / ${milestone.target} ${milestone.unitLabel})`}
                </dd>
              </div>
              <div><dt>Zertifikats-ID</dt><dd><code>{milestone.id}</code></dd></div>
            </dl>
            <p className="sp-certificate-footnote">{milestone.subtitle}</p>
            <div className="sp-certificate-actions sp-no-print">
              <button type="button" className="sp-profile-primary" onClick={() => window.print()}>
                <Printer size={16} aria-hidden="true" /> Zertifikat drucken
              </button>
            </div>
          </section>
        )}
      </div>
    </dialog>
  )
}

function ArchiveTrophyDetails({ competition, edition, onClose }: {
  competition: HistoricalCompetition
  edition: HistoricalEdition
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const opener = document.activeElement
    element.showModal()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])

  const plaqueLines = [
    competition.title.toUpperCase(),
    String(edition.year),
    edition.status === 'awarded' && edition.winner
      ? edition.winner.toUpperCase()
      : editionStatusLabels[edition.status].toUpperCase(),
  ]

  return (
    <dialog
      ref={dialog}
      className="sp-trophy-dialog"
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
    >
      <header className="sp-trophy-header">
        <div>
          <p>{coreSportLabels[competition.sport]} · {competition.division} · {edition.year}</p>
          <h2 id={titleId}>{competition.title}</h2>
        </div>
        <button type="button" className="sp-profile-icon" aria-label="Archivansicht schließen" onClick={onClose} autoFocus>
          <X size={20} />
        </button>
      </header>
      <TrophyViewer shape={competition.shape} title={`${competition.title} ${edition.year}`} plaqueLines={plaqueLines} />
      <div className="sp-trophy-details">
        <section className="sp-trophy-result" aria-label="Originaltrophäe">
          <h3>{competition.original}</h3>
          <p>Historisches Modell nach offizieller Vorlage ({competition.cadence === 'quadrennial' ? '4-Jahres-Turnus' : 'jährlich'}).</p>
          <a href={competition.reference} target="_blank" rel="noopener noreferrer">
            Wettbewerbsarchiv bei {competition.source} ({competition.host}) <ExternalLink size={15} aria-hidden="true" />
          </a>
        </section>
        <section className="sp-trophy-result" aria-label="Ausgabe nach Jahr">
          <div className="sp-history-status-row">
            <span className="sp-history-status" data-status={edition.status}>{editionStatusLabels[edition.status]}</span>
            <small>{edition.year}</small>
          </div>
          {edition.status === 'awarded' && edition.winner ? (
            <>
              <strong>{edition.winner}</strong>
              {edition.detail && <p>{edition.detail}</p>}
            </>
          ) : (
            <p>{edition.note ?? editionFallbackNote(edition.status)}</p>
          )}
          <a href={edition.reference} target="_blank" rel="noopener noreferrer">
            Offizieller Beleg bei {edition.source} ({edition.host}) <ExternalLink size={15} aria-hidden="true" />
          </a>
        </section>
        <p className="sp-history-readonly-note">
          Nur-Lese-Eintrag aus dem historischen Katalog 2000–2026. Das Durchsuchen vergibt keine persönliche Profil-Trophäe.
        </p>
      </div>
    </dialog>
  )
}

function badgeList(ids: readonly string[]) {
  return ids.flatMap(id => badgeById(id) ?? [])
}

function ProfileAvatar({ name, photo }: { name: string; photo?: string }) {
  const letters = (name.match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 2).map(word => [...word][0].toUpperCase()).join('')
  return <div className="sp-profile-avatar" aria-hidden="true">{photo ? <img src={photo} alt="" /> : letters || 'S'}</div>
}

function ProfilePosts({ posts, loading, problem }: { posts: SharedPost[]; loading?: boolean; problem?: string }) {
  if (loading) return <p className="sp-profile-empty" role="status">Beiträge werden geladen …</p>
  if (problem) return <p className="sp-profile-empty" role="alert">{problem}</p>
  if (!posts.length) return <p className="sp-profile-empty">Noch keine Beiträge veröffentlicht.</p>
  return <div className="sp-profile-post-grid">
    {posts.map(post => <a key={post.id} href={'/?post=' + encodeURIComponent(post.id)} aria-label={`Beitrag öffnen · ${describeSport(post.sport).label}${post.text ? ': ' + post.text : ''}`}>
      {post.mediaUrl ? <img loading="lazy" src={post.mediaUrl} alt="" /> : <div className="sp-profile-text-tile" data-sport={post.sport}>
        <small className="sp-profile-tile-sport">
          {hasCustomSportIcon(post.sport) && <SportIcon sport={post.sport} size={14} />}
          <span>{describeSport(post.sport).label}</span>
        </small>
        <p>{post.text}</p>
      </div>}
    </a>)}
  </div>
}

function TrophyShowcase({ trophies, onOpen, onManage, onDiscover }: {
  trophies: Badge[]
  onOpen: (badge: Badge) => void
  onManage?: () => void
  onDiscover?: () => void
}) {
  return <section className="sp-showcase" aria-label="Trophäenvitrine">
    <header><h2><Trophy size={18} aria-hidden="true" /> Trophäenvitrine</h2>
      {onManage && <button className="sp-profile-quiet" type="button" onClick={onManage}>Vitrine bearbeiten</button>}
    </header>
    {!trophies.length ? <div className="sp-showcase-empty">
      <p>Hier ist Platz für deine bestätigten Erfolge.</p>
      {onDiscover && <button className="sp-profile-quiet" type="button" onClick={onDiscover}>Trophäen entdecken <ChevronRight size={15} /></button>}
    </div> : <div className="sp-showcase-grid">
      {trophies.map(badge => <button key={badge.id} type="button" aria-haspopup="dialog" onClick={() => onOpen(badge)}>
        <span className="sp-showcase-image"><TrophyImage shape={badge.shape} /></span>
        <strong>{badge.title}</strong>
        <small>{badge.original?.division ?? describeSport(badge.sport).label}</small>
      </button>)}
    </div>}
  </section>
}

function ShowcaseEditor({ unlocked, selected, onSave, onClose }: {
  unlocked: Badge[]
  selected: string[]
  onSave: (ids: string[]) => Promise<void>
  onClose: () => void
}) {
  const [choices, setChoices] = useState(selected)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  useEffect(() => {
    const element = dialog.current
    const opener = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setProblem('')
    try { await onSave(choices); onClose() }
    catch (error) { setProblem(errorMessage(error)); setBusy(false) }
  }

  return <dialog ref={dialog} className="sp-trophy-dialog sp-showcase-editor" aria-labelledby={title}
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <header className="sp-trophy-header"><h2 id={title}>Vitrine bearbeiten</h2><button className="sp-profile-icon" type="button" aria-label="Schließen" onClick={onClose} disabled={busy}><X size={20} /></button></header>
    <form className="sp-trophy-details" onSubmit={event => void save(event)}>
      <p>Wähle bis zu drei bestätigte Trophäen. Die Auswahl ist für Besucher deines Profils sichtbar.</p>
      {unlocked.map(badge => <label key={badge.id} className="sp-showcase-choice">
        <TrophyImage shape={badge.shape} />
        <span><strong>{badge.title}</strong><small>{badge.original?.division ?? describeSport(badge.sport).label}</small></span>
        <input type="checkbox" checked={choices.includes(badge.id)} disabled={busy || (choices.length === 3 && !choices.includes(badge.id))}
          onChange={event => setChoices(current => event.target.checked ? [...current, badge.id] : current.filter(id => id !== badge.id))} />
      </label>)}
      {problem && <p className="sp-trophy-error" role="alert">{problem}</p>}
      <button className="sp-profile-primary" type="submit" disabled={busy}>{busy ? 'Wird gespeichert …' : 'Vitrine speichern'}</button>
    </form>
  </dialog>
}

function useProfilePosts(id?: string) {
  const [result, setResult] = useState<{ id: string; value?: CommunityProfilePage; problem?: string }>()
  useEffect(() => {
    if (!id) return
    const controller = new AbortController()
    void communityRequest<CommunityProfilePage>('/profiles/' + encodeURIComponent(id), { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setResult({ id, value })
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ id, problem: errorMessage(error) })
    })
    return () => controller.abort()
  }, [id])
  return result?.id === id ? result : undefined
}

export function PublicProfilePage({ id }: { id: string }) {
  const result = useProfilePosts(id)
  const [selected, setSelected] = useState<Badge | null>(null)
  const [notice, setNotice] = useState('')
  const profile = result?.value?.profile
  const trophies = badgeList(profile?.showcase ?? [])
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: profile?.name, url: location.href })
      else { await navigator.clipboard.writeText(location.href); setNotice('Profillink kopiert.') }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setNotice('Der Link konnte nicht geteilt werden.')
    }
  }
  return <div className="app app--shared sp-profile-public"><main className="sp-profile">
    <header className="sp-public-header"><a href="/app" aria-label="Zum Feed"><ArrowLeft size={22} /> Sporty</a></header>
    {profile && <>
      <section className="sp-profile-hero">
        <ProfileAvatar name={profile.name} />
        <div className="sp-profile-identity"><h1>{profile.name}</h1></div>
        <button className="sp-profile-icon" type="button" aria-label="Profil teilen" onClick={() => void share()}><Link2 size={20} /></button>
      </section>
      {notice && <p className="sp-profile-status" role="status">{notice}</p>}
      {!!trophies.length && <TrophyShowcase trophies={trophies} onOpen={setSelected} />}
      <h2 className="sp-profile-public-posts"><Grid3X3 size={18} aria-hidden="true" /> Beiträge</h2>
    </>}
    <ProfilePosts posts={result?.value?.posts ?? []} loading={!result} problem={result?.problem} />
    {selected && <TrophyDetails badge={selected} mode="public" onClose={() => setSelected(null)} />}
  </main></div>
}

function AchievementReview({ submissions, onDecision }: {
  submissions: Claim[]
  onDecision: (id: string, decision: 'approved' | 'rejected') => Promise<void>
}) {
  const [active, setActive] = useState<string>()
  const [problem, setProblem] = useState('')
  const [status, setStatus] = useState('')

  async function decide(id: string, decision: 'approved' | 'rejected') {
    if (active) return
    setActive(id)
    setProblem('')
    setStatus('')
    try {
      await onDecision(id, decision)
      setStatus(decision === 'approved' ? 'Nachweis bestätigt.' : 'Nachweis abgelehnt.')
    } catch (reason) {
      setProblem(errorMessage(reason))
    } finally {
      setActive(undefined)
    }
  }

  return <section className="sp-profile-panel sp-profile-achievements" aria-label="Trophäennachweise prüfen">
    <div className="sp-profile-sectionhead"><h2>Nachweise prüfen</h2></div>
    {!submissions.length && <p className="sp-profile-description">Aktuell sind keine Nachweise offen.</p>}
    {submissions.map(claim => {
      const link = proofUrl(claim.source)
      return <article className="sp-trophy-submission" key={claim.id}>
        <div><h3>{titleForClaim(claim.badgeId)}</h3><p>{claim.displayName ?? 'Sporty-Konto'}</p></div>
        {link && <a href={link} target="_blank" rel="noreferrer">Beleg ansehen <ExternalLink size={15} aria-hidden="true" /></a>}
        <div className="sp-trophy-form-actions">
          <button type="button" className="sp-profile-primary" disabled={Boolean(active)} onClick={() => void decide(claim.id, 'approved')}>Bestätigen</button>
          <button type="button" className="sp-profile-secondary" disabled={Boolean(active)} onClick={() => void decide(claim.id, 'rejected')}>Ablehnen</button>
        </div>
      </article>
    })}
    {problem && <p className="sp-trophy-error" role="alert">{problem}</p>}
    {status && <p className="sp-profile-status" role="status">{status}</p>}
  </section>
}

type ProfileProps = {
  accountPanel?: ReactNode
  onCookieSettings?: () => void
  showAccountOnEntry?: boolean
  shared?: boolean
  accountId?: string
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
const profileSections = [
  { value: 'posts', label: 'Beiträge', Icon: Grid3X3 },
  { value: 'catalog', label: 'Katalog', Icon: Trophy },
  { value: 'settings', label: 'Einstellungen', Icon: Settings2 },
] as const

export function Profile({ sports, focusSport, city, primary, defaultSport, settings, levels, onSettings, onChooseSports, onPrimary, onDefault, onLevel, onAdmin, onGuide, onMessage, onReset, accountPanel, onCookieSettings, showAccountOnEntry, shared = false, accountId }: ProfileProps) {
  const [profile, setProfile] = useState(() => {
    const fallback = { ...initialProfile, city: city ?? initialProfile.city }
    return { ...fallback, ...readLocal(profileKey, fallback) }
  })
  const [draft, setDraft] = useState<LocalProfile | null>(null)
  const [imageStatus, setImageStatus] = useState('')
  const [savedStatus, setSavedStatus] = useState('')
  const [profileProblem, setProfileProblem] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [section, setSection] = useState<(typeof profileSections)[number]['value']>(showAccountOnEntry ? 'settings' : shared ? 'posts' : 'catalog')
  const [editingShowcase, setEditingShowcase] = useState(false)
  const [visibility, setVisibility] = useState(false)
  const [badgeSport, setBadgeSport] = useState<Sport | null>(() => primary ?? sports[0] ?? null)
  const [requests, setRequests] = useState(() => readLocal<Record<string, VerificationRequest>>(badgesKey, {}))
  const [verification, setVerification] = useState<Badge | null>(null)
  const [remoteAchievements, setRemoteAchievements] = useState<{ owner: string; data?: Achievements; problem?: string }>()
  const [refreshClaims, setRefreshClaims] = useState(0)
  const [communityProfile, setCommunityProfile] = useState<{ scope: string; viewer?: CommunityViewer | null; problem?: string }>()
  const [refreshProfile, setRefreshProfile] = useState(0)
  const [meDashboard, setMeDashboard] = useState<Pick<Dashboard, 'groups' | 'requests'>>({ groups: [], requests: [] })
  const [milestoneTick, setMilestoneTick] = useState(0)
  const [milestoneFilter, setMilestoneFilter] = useState<'all' | MilestoneCategory>('all')
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null)
  const initialHistorySport: CoreTrophySport =
    focusSport && isCoreHistorySport(focusSport)
      ? focusSport
      : primary && isCoreHistorySport(primary)
        ? primary
        : sports[0] && isCoreHistorySport(sports[0])
          ? sports[0]
          : 'tennis'
  const [historySport, setHistorySport] = useState<CoreTrophySport>(initialHistorySport)
  const [historyCompetitionId, setHistoryCompetitionId] = useState<string>(
    () => competitionsForSport(initialHistorySport)[0]?.id ?? 'ao-men',
  )
  const [historyYear, setHistoryYear] = useState<number>(HISTORICAL_MAX_YEAR)
  const [inspectedArchive, setInspectedArchive] = useState<{ competitionId: string; year: number } | null>(null)
  const profileScope = accountId ?? 'guest'
  const milestoneScope = resolveMilestoneScope({ accountId, shared })
  const [milestoneStoreState, setMilestoneStoreState] = useState<{
    scope: string
    records: Record<string, PersistedMilestoneRecord>
  }>(() => ({
    scope: milestoneScope,
    records: loadMilestoneRecords(milestoneScope),
  }))
  const achievements = shared && accountId && remoteAchievements?.owner === accountId ? remoteAchievements : undefined
  const publicProfile = shared && communityProfile?.scope === profileScope ? communityProfile : undefined
  const displayName = shared ? publicProfile?.viewer?.name ?? 'Dein Profil' : profile.name
  const posts = useProfilePosts(publicProfile?.viewer?.id)
  const unlocked = badgeList(achievements?.data?.claims.filter(claim => claim.status === 'approved').map(claim => claim.badgeId) ?? [])
  const pinned = badgeList(achievements?.data?.showcase ?? [])
  useEffect(() => { writeLocal(profileKey, profile) }, [profile])
  useEffect(() => { writeLocal(badgesKey, requests) }, [requests])

  useEffect(() => {
    const refresh = () => setMilestoneTick(tick => tick + 1)
    window.addEventListener('storage', refresh)
    window.addEventListener('sporty:community-matches-changed', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('sporty:community-matches-changed', refresh)
    }
  }, [])

  useEffect(() => {
    if (!shared) return
    const request = new AbortController()
    void api<Dashboard>('/me', { signal: request.signal })
      .then(data => {
        if (!request.signal.aborted) {
          setMeDashboard({
            groups: Array.isArray(data?.groups) ? data.groups : [],
            requests: Array.isArray(data?.requests) ? data.requests : [],
          })
        }
      })
      .catch(() => {
        if (!request.signal.aborted) setMeDashboard({ groups: [], requests: [] })
      })
    return () => request.abort()
  }, [shared, accountId])

  useEffect(() => {
    if (!shared || !accountId) return
    const request = new AbortController()
    void api<Achievements>('/achievements', { signal: request.signal }).then(data => {
      if (!request.signal.aborted) setRemoteAchievements({ owner: accountId, data })
    }).catch(reason => {
      if (!request.signal.aborted) setRemoteAchievements({ owner: accountId, problem: errorMessage(reason) })
    })
    return () => request.abort()
  }, [shared, accountId, refreshClaims])

  useEffect(() => {
    if (!shared) return
    const request = new AbortController()
    void communityRequest<{ viewer: CommunityViewer | null }>('/profile', { signal: request.signal }).then(({ viewer }) => {
      if (!request.signal.aborted) setCommunityProfile({ scope: profileScope, viewer })
    }).catch(reason => {
      if (!request.signal.aborted) setCommunityProfile({ scope: profileScope, problem: errorMessage(reason) })
    })
    return () => request.abort()
  }, [shared, profileScope, refreshProfile])

  const selectedSports = sports.map(describeSport)
  const focused = focusSport && sports.includes(focusSport) ? describeSport(focusSport) : undefined
  const visibleSports = focused ? [focused] : selectedSports
  const activeBadgeSport = focused?.id ?? (badgeSport && sports.includes(badgeSport) ? badgeSport : sports[0])

  const milestoneRecipientName = shared ? (publicProfile?.viewer?.name ?? 'Sporty-Mitglied') : profile.name
  const primaryMilestoneSport = primary ?? sports[0]
  const milestoneSportLabel = primaryMilestoneSport ? describeSport(primaryMilestoneSport).label : 'Alle Sportarten'

  const milestoneSnapshot = useMemo(
    () =>
      readUserActivitySnapshot({
        shared,
        sports,
        levels,
        city: profile.city || city || 'Berlin',
        dashboard: shared ? meDashboard : null,
        sharedPosts: posts?.value?.posts ?? null,
      }),
    [shared, sports, levels, profile.city, city, meDashboard, posts?.value?.posts, milestoneTick, section],
  )

  const activeMilestoneRecords = useMemo(
    () => (milestoneStoreState.scope === milestoneScope ? milestoneStoreState.records : loadMilestoneRecords(milestoneScope)),
    [milestoneStoreState, milestoneScope],
  )

  const milestoneEval = useMemo(() => {
    return evaluateUserMilestones(milestoneSnapshot, activeMilestoneRecords, {
      recipientName: milestoneRecipientName,
      sportLabel: milestoneSportLabel,
    })
  }, [milestoneSnapshot, activeMilestoneRecords, milestoneRecipientName, milestoneSportLabel])

  useEffect(() => {
    if (milestoneEval.newlyUnlockedIds.length > 0) {
      saveMilestoneRecords(milestoneScope, milestoneEval.records)
      setMilestoneStoreState({ scope: milestoneScope, records: milestoneEval.records })
    } else if (milestoneStoreState.scope !== milestoneScope) {
      setMilestoneStoreState({ scope: milestoneScope, records: milestoneEval.records })
    }
  }, [milestoneScope, milestoneEval, milestoneStoreState.scope])

  const allMilestones = milestoneEval.milestones
  const unlockedMilestoneCount = allMilestones.filter(item => item.unlocked).length
  const filteredMilestones = milestoneFilter === 'all'
    ? allMilestones
    : allMilestones.filter(item => item.category === milestoneFilter)
  const selectedMilestone = selectedMilestoneId
    ? allMilestones.find(item => item.id === selectedMilestoneId) ?? null
    : null

  const historyCompetitions = competitionsForSport(historySport)
  const activeCompetition = historyCompetitions.find(item => item.id === historyCompetitionId) ?? historyCompetitions[0]
  const activeEdition = activeCompetition
    ? (editionForYear(activeCompetition.id, historyYear) ?? activeCompetition.editions[activeCompetition.editions.length - 1])
    : undefined
  const inspectedArchiveCompetition = inspectedArchive
    ? competitionsForSport(historySport).find(item => item.id === inspectedArchive.competitionId) ??
      historicalSports.flatMap(competitionsForSport).find(item => item.id === inspectedArchive.competitionId)
    : undefined
  const inspectedArchiveEdition = inspectedArchiveCompetition && inspectedArchive
    ? editionForYear(inspectedArchiveCompetition.id, inspectedArchive.year)
    : undefined

  function selectHistorySport(nextSport: CoreTrophySport) {
    setHistorySport(nextSport)
    const first = competitionsForSport(nextSport)[0]
    if (first) setHistoryCompetitionId(first.id)
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || savingProfile) return
    const handle = draft.handle.trim().replace(/^@+/u, '')
    const name = draft.name.trim() || (!shared ? initialProfile.name : '')
    if (shared) {
      if (name.length < 2) {
        setProfileProblem('Wähle einen Anzeigenamen mit mindestens zwei Zeichen.')
        return
      }
      setSavingProfile(true)
      setProfileProblem('')
      try {
        const viewer = await saveCommunityProfile(name)
        setCommunityProfile({ scope: profileScope, viewer })
      } catch (reason) {
        setProfileProblem(errorMessage(reason))
        return
      } finally {
        setSavingProfile(false)
      }
    }
    setProfile({ ...draft, name, handle: handle || initialProfile.handle, city: draft.city.trim(), bio: draft.bio.trim() })
    setDraft(null)
    setSavedStatus('Profil gespeichert.')
  }

  function reloadAchievements() {
    setRemoteAchievements(undefined)
    setRefreshClaims(count => count + 1)
  }

  function findAccount() {
    setVerification(null)
    setSection('settings')
    requestAnimationFrame(() => {
      const panel = document.getElementById('account-heading')?.closest('section')
      panel?.scrollIntoView({ block: 'center' })
      panel?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
    })
  }

  async function saveShowcase(ids: string[]) {
    const { showcase } = await api<{ showcase: string[] }>('/achievements/showcase', { method: 'PUT', data: { badges: ids } })
    setRemoteAchievements(current => !current?.data || current.owner !== accountId
      ? current : { owner: current.owner, data: { ...current.data, showcase } })
    setSavedStatus('Vitrine gespeichert.')
  }

  function editProfile() {
    setDraft({ ...profile, name: shared ? publicProfile?.viewer?.name ?? '' : profile.name })
    setImageStatus('')
    setSavedStatus('')
    setProfileProblem('')
  }

  async function saveProof(badge: Badge, source: string) {
    if (!shared) {
      setRequests(current => ({ ...current, [badge.id]: { source, kind: badge.kind } }))
      return
    }
    const { claim } = await api<{ claim: Claim }>('/achievements/claims', { method: 'POST', data: { badgeId: badge.id, source } })
    setRemoteAchievements(current => {
      if (!current?.data || current.owner !== accountId) return current
      const claims = [claim, ...current.data.claims.filter(item => item.badgeId !== claim.badgeId)]
      return { owner: current.owner, data: { ...current.data, claims } }
    })
  }

  async function reviewProof(id: string, decision: 'approved' | 'rejected') {
    const { claim } = await api<{ claim: Claim }>('/achievements/claims/' + encodeURIComponent(id), { method: 'PATCH', data: { decision } })
    setRemoteAchievements(current => {
      if (!current?.data || current.owner !== accountId) return current
      const submissions = current.data.submissions?.filter(item => item.id !== claim.id)
      return { owner: current.owner, data: { ...current.data, submissions } }
    })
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

  return (
    <div className="sp-profile">
      <section className="sp-profile-hero">
        <ProfileAvatar name={shared && !publicProfile?.viewer ? '' : displayName} photo={profile.avatar} />
        <div className="sp-profile-identity">
          <h1>{displayName}</h1>
          {!shared && <p>@{profile.handle}</p>}
          {profile.showCity && profile.city && <span><MapPin size={13} />{profile.city}</span>}
        </div>
        <dl className="sp-profile-stats" aria-label="Profilübersicht">
          {shared && <div><dt>Beiträge</dt><dd>{posts?.value?.posts.length ?? 0}</dd></div>}
          <div><dt>Sportarten</dt><dd>{visibleSports.length}</dd></div>
          <div><dt>Auszeichnungen</dt><dd>{unlockedMilestoneCount + unlocked.length}</dd></div>
        </dl>
        {profile.showBio && profile.bio && <p className="sp-profile-bio">{profile.bio}</p>}
        <div className="sp-profile-sportchips">
          {visibleSports.map(({ id, label }) => <span key={id}>{hasCustomSportIcon(id) ? <SportIcon sport={id} size={18} /> : <SportyMark sport={id} size={18} />}{label}{profile.showLevels && levels[id] && <small>{levels[id]}</small>}</span>)}
        </div>
        <div className="sp-profile-actions">
          <button type="button" className="sp-profile-secondary" disabled={shared && !publicProfile?.problem && publicProfile?.viewer === undefined}
            onClick={editProfile}>Profil bearbeiten</button>
          {publicProfile?.viewer && <a className="sp-profile-secondary" href={communityProfilePath(publicProfile.viewer.id)}><Link2 size={16} aria-hidden="true" /> Öffentliches Profil</a>}
        </div>
      </section>

      {savedStatus && <p className="sp-profile-status" role="status"><Check size={15} />{savedStatus}</p>}
      {publicProfile?.problem && !draft && <p className="sp-profile-status" role="alert">{publicProfile.problem}<button type="button" className="sp-profile-secondary" onClick={() => setRefreshProfile(count => count + 1)}>Erneut versuchen</button></p>}
      {draft && <form className="sp-profile-panel sp-profile-form" onSubmit={event => void saveProfile(event)}>
        <div className="sp-profile-sectionhead"><h2>Profil bearbeiten</h2><button type="button" className="sp-profile-icon" aria-label="Bearbeiten schließen" onClick={() => setDraft(null)} disabled={savingProfile}><X size={19} /></button></div>
        {shared && <p className="sp-profile-description">Dein Anzeigename ist in der Community sichtbar. Foto und weitere Profilangaben bleiben auf diesem Gerät.</p>}
        <div className="sp-profile-avatar-edit">
          <label className="sp-profile-secondary sp-profile-photo"><Camera size={16} />Profilfoto wählen<input type="file" accept="image/*" onChange={event => updatePhoto(event.target.files?.[0])} /></label>
          {draft.avatar && <button type="button" className="sp-profile-quiet" onClick={() => setDraft({ ...draft, avatar: '' })}>Foto entfernen</button>}
          {imageStatus && <small role="status">{imageStatus}</small>}
        </div>
        <div className="sp-profile-field-grid">
          <label>Anzeigename<input required minLength={shared ? 2 : undefined} maxLength={36} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
          {!shared && <label>Nutzername<input required maxLength={26} value={draft.handle} onChange={event => setDraft({ ...draft, handle: event.target.value })} /></label>}
        </div>
        <label>Stadt<input maxLength={38} value={draft.city} onChange={event => setDraft({ ...draft, city: event.target.value })} /></label>
        <label>Über mich <small>optional</small><textarea maxLength={160} rows={3} value={draft.bio} placeholder="Was treibt dich beim Sport an?" onChange={event => setDraft({ ...draft, bio: event.target.value })} /></label>
        {profileProblem && <p className="sp-trophy-error" role="alert">{profileProblem}</p>}
        <button className="sp-profile-primary" type="submit" disabled={savingProfile}>{savingProfile ? 'Wird gespeichert …' : 'Profil speichern'}</button>
      </form>}
      {shared && <TrophyShowcase trophies={pinned} onOpen={setVerification}
        onManage={unlocked.length ? () => {
          if (!publicProfile?.viewer) { editProfile(); return }
          setSavedStatus('')
          setEditingShowcase(true)
        } : undefined}
        onDiscover={() => setSection('catalog')} />}
      <div className="sp-profile-tabs" role="group" aria-label="Profilbereich">
        {profileSections.filter(item => shared || item.value !== 'posts').map(({ value, label, Icon }) =>
          <button key={value} type="button" aria-pressed={section === value} onClick={() => setSection(value)}>
            <Icon size={18} aria-hidden="true" /> {label}
          </button>)}
      </div>
      {section === 'posts' && <ProfilePosts posts={posts?.value?.posts ?? []}
        loading={Boolean(shared && !publicProfile?.problem && (publicProfile?.viewer === undefined || (publicProfile.viewer && !posts)))}
        problem={posts?.problem} />}
      <div className="sp-profile-catalog" hidden={section !== 'catalog'}>
        <section className="sp-profile-panel sp-profile-achievements" aria-labelledby="sp-milestones-heading">
          <div className="sp-profile-sectionhead">
            <h2 id="sp-milestones-heading">Meine Auszeichnungen</h2>
            <span className="sp-milestone-summary">{unlockedMilestoneCount} / {allMilestones.length} freigeschaltet</span>
          </div>
          <p className="sp-profile-description">Medaillen, Trophäen und Zertifikate aus deinen gespeicherten Sporty-Aktivitäten.</p>
          <div className="sp-milestone-filters" role="group" aria-label="Auszeichnungen filtern">
            {milestoneFilterOptions.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={milestoneFilter === value}
                onClick={() => setMilestoneFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="sp-milestone-grid">
            {filteredMilestones.map(item => {
              const earnedDate = formatGermanDate(item.earnedAt)
              const percent = Math.min(100, Math.round((item.current / item.target) * 100))
              return (
                <button
                  key={item.id}
                  type="button"
                  className="sp-milestone-card"
                  data-unlocked={item.unlocked}
                  aria-haspopup="dialog"
                  onClick={() => setSelectedMilestoneId(item.id)}
                >
                  <span className="sp-milestone-preview">
                    <TrophyImage shape={item.shape} finish={item.finish} />
                  </span>
                  <span className="sp-milestone-body">
                    <span className="sp-milestone-badges">
                      <span className="sp-milestone-type">{milestoneCategoryLabels[item.category]}</span>
                      <span className="sp-milestone-state" data-unlocked={item.unlocked}>
                        {item.unlocked ? (
                          <><BadgeCheck size={13} aria-hidden="true" /> Freigeschaltet</>
                        ) : 'Gesperrt'}
                      </span>
                    </span>
                    <strong>{item.title}</strong>
                    {item.unlocked ? (
                      <small className="sp-milestone-date">
                        {earnedDate ? `Erhalten am ${earnedDate}` : 'Freigeschaltet'}
                      </small>
                    ) : (
                      <>
                        <span className="sp-milestone-progress" aria-hidden="true">
                          <span style={{ width: `${percent}%` }} />
                        </span>
                        <small className="sp-milestone-count">
                          {item.current} / {item.target} {item.unitLabel}
                        </small>
                        <small className="sp-milestone-hint">{item.unlockAction}</small>
                      </>
                    )}
                  </span>
                  <ChevronRight className="sp-profile-badge-arrow" size={16} aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </section>

        <section className="sp-profile-panel sp-profile-history" aria-labelledby="sp-history-heading">
          <div className="sp-profile-sectionhead">
            <h2 id="sp-history-heading">Historischer Katalog 2000–2026</h2>
          </div>
          <p className="sp-profile-description">
            Offizielle Siegerinnen, Sieger und Trophäenmodelle aller fünf Kernsportarten von 2000 bis 2026 (Nur-Lese-Archiv).
          </p>
          <div className="sp-history-sports" role="group" aria-label="Sportart im historischen Katalog">
            {historicalSports.map(sportId => (
              <button
                key={sportId}
                type="button"
                aria-pressed={historySport === sportId}
                onClick={() => selectHistorySport(sportId)}
              >
                {coreSportLabels[sportId]}
              </button>
            ))}
          </div>
          {activeCompetition && activeEdition && (
            <>
              <div className="sp-history-controls">
                <label className="sp-history-field">
                  <span>Wettbewerb</span>
                  <select
                    value={activeCompetition.id}
                    onChange={event => setHistoryCompetitionId(event.target.value)}
                  >
                    {historyCompetitions.map(comp => (
                      <option key={comp.id} value={comp.id}>{comp.title} · {comp.division}</option>
                    ))}
                  </select>
                </label>
                <div className="sp-history-year-wrap">
                  <span className="sp-history-year-label">Jahr</span>
                  <div className="sp-history-year-stepper">
                    <button
                      type="button"
                      className="sp-profile-icon"
                      aria-label="Vorheriges Jahr"
                      disabled={historyYear <= HISTORICAL_MIN_YEAR}
                      onClick={() => setHistoryYear(year => Math.max(HISTORICAL_MIN_YEAR, year - 1))}
                    >
                      <ChevronLeft size={18} aria-hidden="true" />
                    </button>
                    <select
                      aria-label="Jahr auswählen"
                      value={historyYear}
                      onChange={event => setHistoryYear(Number(event.target.value))}
                    >
                      {historicalYears.map(year => (
                        <option key={year} value={year}>{year}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="sp-profile-icon"
                      aria-label="Nächstes Jahr"
                      disabled={historyYear >= HISTORICAL_MAX_YEAR}
                      onClick={() => setHistoryYear(year => Math.min(HISTORICAL_MAX_YEAR, year + 1))}
                    >
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
              <article className="sp-history-card">
                <button
                  type="button"
                  className="sp-history-preview-btn"
                  aria-haspopup="dialog"
                  onClick={() => setInspectedArchive({ competitionId: activeCompetition.id, year: activeEdition.year })}
                >
                  <span className="sp-profile-badge-preview">
                    <TrophyImage shape={activeCompetition.shape} />
                  </span>
                  <span className="sp-history-preview-caption">
                    <strong>{activeCompetition.original}</strong>
                    <small>3D-Ansicht öffnen</small>
                  </span>
                  <ChevronRight className="sp-profile-badge-arrow" size={16} aria-hidden="true" />
                </button>
                <div className="sp-history-meta">
                  <div className="sp-history-status-row">
                    <span className="sp-history-status" data-status={activeEdition.status}>
                      {editionStatusLabels[activeEdition.status]}
                    </span>
                    <small>{activeCompetition.title} · {activeEdition.year}</small>
                  </div>
                  {activeEdition.status === 'awarded' && activeEdition.winner ? (
                    <>
                      <strong className="sp-history-winner">{activeEdition.winner}</strong>
                      {activeEdition.detail && <p className="sp-history-detail">{activeEdition.detail}</p>}
                    </>
                  ) : (
                    <p className="sp-history-note">{activeEdition.note ?? editionFallbackNote(activeEdition.status)}</p>
                  )}
                  <p className="sp-history-source">
                    Quelle: {activeEdition.source} · {activeEdition.host}
                  </p>
                  <a
                    className="sp-history-link"
                    href={activeEdition.reference}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Offizielle Quelle bei {activeEdition.source} <ExternalLink size={14} aria-hidden="true" />
                  </a>
                </div>
              </article>
            </>
          )}
        </section>

        <section className="sp-profile-panel sp-profile-achievements" aria-labelledby="sp-official-claims-heading">
          <div className="sp-profile-sectionhead">
            <h2 id="sp-official-claims-heading">Persönliche Nachweise · Offizielle Trophäen</h2>
            {(shared || profile.showBadges) && !focused && activeBadgeSport && selectedSports.length > 1 && <label className="sp-profile-badge-filter">
              <span className="sr-only">Sport für Trophäen</span>
              <select value={activeBadgeSport} onChange={event => setBadgeSport(event.target.value)}>
                {selectedSports.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>}
          </div>
          {(shared || profile.showBadges) && activeBadgeSport ? <>
            <p className="sp-profile-description">Wähle eine Trophäe, um sie in 3D anzusehen oder einen Nachweis einzureichen.</p>
            <div className="sp-profile-badges">
              {badgesForSport(activeBadgeSport).map(badge => {
                const claim = achievements?.data?.claims.find(item => item.badgeId === badge.id)
                return <button key={badge.id} type="button" className="sp-profile-badge" aria-haspopup="dialog" onClick={() => setVerification(badge)}>
                  <span className="sp-profile-badge-preview"><TrophyImage shape={badge.shape} /></span>
                  <span className="sp-profile-badge-meta">
                    <strong>{badge.title}</strong>
                    <small>{badge.original?.division ?? verificationLabels[badge.kind]}</small>
                    {claim && <small>{claim.status === 'approved' && <BadgeCheck size={14} />}{claimLabels[claim.status]}</small>}
                    {!shared && requests[badge.id] && <small>Nachweisentwurf</small>}
                  </span>
                  <ChevronRight className="sp-profile-badge-arrow" size={16} aria-hidden="true" />
                </button>
              })}
            </div>
            {achievements?.problem && <p className="sp-trophy-error" role="alert">{achievements.problem}</p>}
            {accountId && (achievements?.problem || achievements?.data?.claims.some(claim => claim.status === 'pending')) && <button type="button" className="sp-profile-secondary sp-trophy-refresh" onClick={reloadAchievements}>Prüfstatus aktualisieren</button>}
          </> : <p className="sp-profile-description">{profile.showBadges ? 'Wähle eine Sportart, um Trophäen zu sehen.' : 'Trophäen sind in der Profilansicht ausgeblendet.'}</p>}
        </section>
      </div>
      {selectedMilestone && <MilestoneDetails key={selectedMilestone.id} milestone={selectedMilestone} onClose={() => setSelectedMilestoneId(null)} />}
      {inspectedArchiveCompetition && inspectedArchiveEdition && (
        <ArchiveTrophyDetails
          key={`${inspectedArchiveCompetition.id}:${inspectedArchiveEdition.year}`}
          competition={inspectedArchiveCompetition}
          edition={inspectedArchiveEdition}
          onClose={() => setInspectedArchive(null)}
        />
      )}
      {verification && <TrophyDetails key={verification.id} badge={verification} draft={requests[verification.id]}
          claim={achievements?.data?.claims.find(item => item.badgeId === verification.id)}
          mode={shared ? accountId ? 'account' : 'guest' : 'local'}
          claimsPending={Boolean(accountId && !achievements)}
          claimsError={achievements?.problem}
          onRefresh={reloadAchievements}
          onSave={source => saveProof(verification, source)}
          onFindAccount={findAccount}
          onClose={() => setVerification(null)} />}
      {editingShowcase && <ShowcaseEditor unlocked={unlocked} selected={pinned.map(badge => badge.id)} onSave={saveShowcase} onClose={() => setEditingShowcase(false)} />}
      <div className="sp-profile-settings" hidden={section !== 'settings'}>
      {achievements?.data?.reviewer && <AchievementReview submissions={achievements.data.submissions ?? []} onDecision={reviewProof} />}

      {accountPanel}

      <section className="sp-profile-panel">
        <div className="sp-profile-sectionhead"><h2>{focused ? `Mein Profil · ${focused.label}` : 'Meine Sportarten'}</h2>{onChooseSports && <button type="button" className="sp-profile-secondary" onClick={onChooseSports}>Sportarten bearbeiten</button>}</div>
        <div className="sp-profile-field-grid sp-profile-sport-levels">
          {visibleSports.map(({ id, label }) => {
            const level = levels[id] ?? ''
            const presentation = getSportPresentation(id)
            const defaults = [...coreSportLevels, ...(sportRank(id)?.options ?? [])]
            const options = defaults.includes(level) || !level ? defaults : [level, ...defaults]
            const field = id === 'bjj' ? 'BJJ-Niveau oder Gürtel' : `${label} · ${presentation.level}`
            return <label key={id}>{field}
              <select value={level} onChange={event => onLevel(id, event.target.value)}>
                <option value="">Auswählen</option>
                {options.map(option => <option key={option}>{option}</option>)}
              </select>
            </label>
          })}
          <label>Im Überblick priorisieren<select value={primary ?? ''} onChange={event => onPrimary(event.target.value || null)}><option value="">Gleich gewichten</option>{selectedSports.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>
          <label>Beim Öffnen anzeigen<select value={defaultSport ?? ''} onChange={event => onDefault(event.target.value || null)}><option value="">Gemeinsamer Überblick</option>{selectedSports.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>
        </div>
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
          {visibility && <div className="sp-profile-visibility"><p>{shared ? 'Diese Einstellungen gelten auf diesem Gerät. Im öffentlichen Profil erscheinen dein Anzeigename, deine veröffentlichten Beiträge und die ausgewählten Trophäen.' : 'Name, Nutzername und gewählte Sportarten sind im Demo-Profil sichtbar. Die übrigen Angaben lassen sich einzeln ausblenden.'}</p>{visibilityOptions.filter(([key]) => !shared || key !== 'showBadges').map(([key, label]) => <label key={key}>{profile[key] ? <Eye size={15} /> : <EyeOff size={15} />}<span>{label}</span><input type="checkbox" role="switch" checked={profile[key]} onChange={event => setProfile({ ...profile, [key]: event.target.checked })} /></label>)}</div>}
          <button type="button" onClick={onMessage}><MessageCircle size={17} /><span>Nachrichten</span><ChevronRight size={17} /></button>
          {onCookieSettings && <button type="button" onClick={onCookieSettings}><Settings2 size={17} aria-hidden="true" /><span>Cookie-Einstellungen</span><ChevronRight size={17} aria-hidden="true" /></button>}
          <button type="button" onClick={onGuide}><CircleHelp size={17} /><span>Kurzanleitung</span><ChevronRight size={17} /></button>
          {!shared && <button type="button" onClick={onAdmin}><Terminal size={17} /><span>Admin-Terminal</span><ChevronRight size={17} /></button>}
          <button type="button" onClick={onReset}><Settings2 size={17} /><span>{shared ? 'Geräteeinstellungen zurücksetzen' : 'Demo neu starten'}</span><ChevronRight size={17} /></button>
        </div>
      </section>
      </div>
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
