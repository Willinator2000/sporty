import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  ArrowLeft, ArrowUpRight, Bell, Bookmark, CalendarDays, CalendarPlus, Check, ChevronRight, CircleHelp,
  Clock3, Ellipsis, FileText, Flag, Globe2, Heart, ImagePlus, ListFilter, MapPin, MessageCircle, Plus, RotateCw, Send,
  ShoppingBag, Trash2, Trophy, UserRoundPlus, Users, Video, X,
} from 'lucide-react'
import { requestLabel, roundHref, shortDate, timeLabel, withRoundsReturn } from '../pilot/src/data'
import {
  CommunityError, communityFeedPath, communityProfilePath, communityRequest, encodeCommunityImage, saveCommunityProfile, validCommunityImage,
  type CommunityViewer, type SharedComment, type SharedCommentsResponse, type SharedPost, type SharedPostKind, type SharedRound,
} from './communityApi'
import { readSavedFeedPreference, saveFeedPreference } from './cookiePreferences'
import { SportIcon, hasCustomSportIcon } from './SportIcon'
import { describeSport, isCoreRoundSport, isFeaturedSport, type FeaturedSport, type Sport } from './sports'
import { getSportPresentation } from './sportPersonalization'
import './community.css'

type Tab = 'home' | 'matches' | 'discover' | 'profile' | 'more'
type ExploreSection = 'bookings' | 'market' | 'events' | 'rankings'

interface CommunityProps {
  sport: Sport
  onNavigate: (tab: Tab) => void
  onMessage: (name: string) => void
  onExplore?: (section: ExploreSection) => void
  initialFollowing?: string[]
  blocked?: string[]
  onFollowingChange?: (following: string[]) => void
}

type PostKind = 'text' | 'photo' | 'video' | 'question' | 'invitation'
export type ComposerMode = 'text' | 'photo' | 'question' | 'invitation'
type PostFilter = 'all' | 'following' | 'clips' | 'saved'

interface Post {
  id: string
  kind: PostKind
  sport: Sport
  author: string
  location: string
  age: string
  text: string
  likes: number
  image?: string
  video?: string
  attachmentId?: string
  own?: boolean
  international?: boolean
}

interface Match {
  id: string
  sport: Sport
  title: string
  format: string
  level: string
  location: string
  district: string
  distance: number | null
  start: string
  duration: number
  slots: number
  host: string
  policy: 'open' | 'approval'
  own?: boolean
  request?: 'pending' | 'accepted' | 'declined'
}

interface MatchState {
  matches: Match[]
  participation: Record<string, 'joined' | 'pending'>
  reminders: string[]
  notified: string[]
}

const SPORTS: Record<FeaturedSport, { formats: string[]; levels: string[]; activity: string; space: string }> = {
  tennis: {
    formats: ['Einzel', 'Doppel', 'Training'],
    levels: ['Alle Level', 'Anfänger', 'Intermediate', 'Fortgeschritten', 'LK 14–20', 'LK 7–13', 'LK 1–6'],
    activity: 'Match',
    space: 'Plätze & Trainer',
  },
  bjj: {
    formats: ['Gi', 'No-Gi', 'Open Mat'],
    levels: ['Alle Level', 'Anfänger', 'Intermediate', 'Weißgurt', 'Blaugurt', 'Lilagurt', 'Braungurt', 'Schwarzgurt'],
    activity: 'Training',
    space: 'Gyms & Coaches',
  },
}

const generalConfig = {
  formats: ['Training', 'Freizeit', 'Wettkampf'],
  levels: ['Alle Level', 'Anfänger', 'Intermediate', 'Fortgeschritten'],
  activity: 'Termin',
  space: 'Orte in der Nähe',
}

const meetupFormats: Record<string, string[]> = {
  padel: ['Doppel', 'Freie Runde', 'Technik'],
  fussball: ['Kleinfeld', 'Halle', 'Großfeld'],
  laufen: ['Lockerer Lauf', 'Intervalle', 'Langer Lauf', 'Trail'],
  krafttraining: ['Kraft', 'Technik', 'Gemeinsame Einheit'],
  basketball: ['Pick-up', '3×3', '5 gegen 5', 'Wurftraining'],
  schwimmen: ['Bahntraining', 'Technik', 'Freiwasser'],
  radfahren: ['Rennrad', 'Gravel', 'Alltagsrunde'],
  bouldern: ['Halle', 'Fels', 'Projekt'],
  schach: ['Blitz', 'Schnellschach', 'Klassisch', 'Analyse'],
}

function sportConfig(sport: Sport) {
  if (isFeaturedSport(sport)) return SPORTS[sport]
  const formats = Object.hasOwn(meetupFormats, sport) ? meetupFormats[sport] : generalConfig.formats
  return { ...generalConfig, formats }
}

const COMPOSER = [
  { key: 'text', label: 'Text', icon: FileText },
  { key: 'photo', label: 'Foto', icon: ImagePlus },
  { key: 'video', label: 'Video', icon: Video },
  { key: 'question', label: 'Frage', icon: CircleHelp },
  { key: 'invitation', label: 'Einladung', icon: Users },
] as const

const POST_FILTERS = [
  { key: 'all', label: 'Für dich' },
  { key: 'following', label: 'Gefolgt' },
  { key: 'clips', label: 'Clips' },
  { key: 'saved', label: 'Gespeichert' },
] as const

const POSTS: Record<FeaturedSport, Post[]> = {
  tennis: [
    {
      id: 'tennis-baseline', kind: 'photo', sport: 'tennis', author: 'Mila Hart',
      location: 'Berlin', age: 'vor 2 Std.', likes: 124, image: '/images/tennis-feed.webp',
      text: 'Morgens auf Sand, bevor die Stadt richtig wach ist. Wer spielt am Wochenende mit?',
    },
    {
      id: 'tennis-doubles', kind: 'invitation', sport: 'tennis', author: 'Jonas Weber',
      location: 'Berlin', age: 'vor 4 Std.', likes: 18,
      text: 'Uns fehlt noch eine Person fürs Feierabend-Doppel in Kreuzberg. Mittleres Niveau und entspannter Ehrgeiz.',
    },
    {
      id: 'tennis-clip', kind: 'video', sport: 'tennis', author: 'Jonas Weber',
      location: 'Berlin', age: 'vor 5 Std.', likes: 42,
      image: '/images/tennis-feed.webp', video: '/images/tennis-clip.mp4',
      text: 'Sandplatz-Stimmung vorm Abendtraining.',
    },
    {
      id: 'tennis-return', kind: 'question', sport: 'tennis', author: 'Noah Vidal',
      location: 'Barcelona', age: 'vor 6 Std.', likes: 57, international: true,
      text: 'Welche Übung hat euch beim Return am meisten geholfen? Ich suche etwas, das wir zu zweit trainieren können.',
    },
  ],
  bjj: [
    {
      id: 'bjj-rolling', kind: 'photo', sport: 'bjj', author: 'Samir Lopes',
      location: 'Berlin', age: 'vor 2 Std.', likes: 96, image: '/images/bjj-feed.webp',
      text: 'Die beste Runde ist oft die, in der man eine neue Bewegung ausprobiert. Danke fürs gemeinsame Rollen!',
    },
    {
      id: 'bjj-open-mat', kind: 'invitation', sport: 'bjj', author: 'Leo Fischer',
      location: 'Berlin', age: 'vor 4 Std.', likes: 21,
      text: 'Open Mat am Wochenende in Neukölln. Gi und No-Gi sind willkommen, alle Gürtelstufen auch.',
    },
    {
      id: 'bjj-clip', kind: 'video', sport: 'bjj', author: 'Samir Lopes',
      location: 'Berlin', age: 'vor 6 Std.', likes: 38,
      image: '/images/bjj-feed.webp', video: '/images/bjj-clip.mp4',
      text: 'Ein Blick auf die Matte vor der Open Mat.',
    },
    {
      id: 'bjj-guard', kind: 'question', sport: 'bjj', author: 'Caio Silva',
      location: 'São Paulo', age: 'vor 8 Std.', likes: 48, international: true,
      text: 'Welche kurzen Drills helfen euch dabei, die Guard unter Druck wieder aufzubauen?',
    },
  ],
}

const MATCH_KEY = 'sporty:community-matches-v1'
const MATCH_EVENT = 'sporty:community-matches-changed'
const ASSET_DB = 'sporty-community-assets'
const BERLIN_ZONE = 'Europe/Berlin'
const localDate = new Intl.DateTimeFormat('en-CA', { timeZone: BERLIN_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
const berlinOffset = new Intl.DateTimeFormat('en-GB', { timeZone: BERLIN_ZONE, timeZoneName: 'longOffset' })
const berlinDay = new Intl.DateTimeFormat('de-DE', { timeZone: BERLIN_ZONE, weekday: 'short', day: '2-digit', month: 'short' })
const berlinTime = new Intl.DateTimeFormat('de-DE', { timeZone: BERLIN_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const berlinHour = new Intl.DateTimeFormat('en-GB', { timeZone: BERLIN_ZONE, hour: 'numeric', hourCycle: 'h23' })

function readLocal<T>(key: string, initial: T): T {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) as T : initial
  } catch {
    return initial
  }
}

function writeLocal<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Keeping the open session usable also supports browsers with disabled storage.
  }
}

function useLocal<T>(key: string, initial: T) {
  const [value, setValue] = useState(() => readLocal(key, initial))
  useEffect(() => writeLocal(key, value), [key, value])
  return [value, setValue] as const
}

function toggleItem(items: string[], item: string) {
  return items.includes(item) ? items.filter(value => value !== item) : [...items, item]
}

function newId() {
  return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)
}

function mountAssetDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(ASSET_DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('attachments')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export function resetCommunityAttachments() {
  try { window.indexedDB?.deleteDatabase(ASSET_DB) } catch { /* IndexedDB may be disabled. */ }
}

async function saveAsset(id: string, file: File) {
  const database = await mountAssetDB()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('attachments', 'readwrite')
      transaction.objectStore('attachments').put(file, id)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    database.close()
  }
}

async function getAsset(id: string) {
  const database = await mountAssetDB()
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const request = database.transaction('attachments').objectStore('attachments').get(id)
      request.onsuccess = () => resolve(request.result as Blob | undefined)
      request.onerror = () => reject(request.error)
    })
  } finally {
    database.close()
  }
}

function Sheet({ title, children, onClose, focusEditor = false }: {
  title: string; children: ReactNode; onClose: () => void; focusEditor?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const node = dialog.current
    if (!node) return
    const trigger = document.activeElement
    if (!node.open) node.showModal()
    const desktopEditor = focusEditor && window.matchMedia('(min-width: 60rem)').matches
    if (desktopEditor) node.querySelector<HTMLElement>('input[autocomplete="nickname"], textarea')?.focus()
    return () => {
      node.close()
      if (desktopEditor && trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [focusEditor])

  return (
    <dialog
      ref={dialog}
      className={focusEditor ? 'community-sheet community-editor-sheet' : 'community-sheet'}
      aria-label={title}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.currentTarget === event.target) onClose() }}
    >
      <div className="community-sheet-inner">
        <header className="community-sheet-header">
          <h2>{title}</h2>
          <button type="button" className="community-icon-button" aria-label="Schließen" onClick={onClose}><X size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

function Avatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => [...part][0]).join('').toLocaleUpperCase('de-DE')
  return <span className="community-avatar" aria-hidden="true">{initials}</span>
}

function PostMedia({ post }: { post: Post }) {
  const [source, setSource] = useState<string>()
  const [broken, setBroken] = useState(false)

  useEffect(() => {
    if (!post.attachmentId) return
    let available = true
    let objectUrl: string | undefined
    void getAsset(post.attachmentId).then(asset => {
      if (!available || !asset) return
      objectUrl = URL.createObjectURL(asset)
      setSource(objectUrl)
    }).catch(() => {
      if (available) setBroken(true)
    })
    return () => {
      available = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [post.attachmentId])

  if (!post.image && !post.video && !post.attachmentId) return null
  const url = post.video ?? post.image ?? source
  return (
    <div className={'community-post-media community-post-media--' + post.sport}>
      {url && !broken && (post.kind === 'video'
        ? <video src={url} poster={post.video ? post.image : undefined} controls playsInline preload="metadata" aria-label={post.video ? 'Demo-Clip zum Beitrag' : 'Video zum Beitrag'} onError={() => setBroken(true)} />
        : <img src={url} alt={post.own ? 'Foto zum Beitrag' : post.sport === 'tennis' ? 'Tennis auf dem Platz' : 'Training auf der Matte'} onError={() => setBroken(true)} loading="lazy" />)}
    </div>
  )
}

interface PostDraft {
  sport: Sport
  kind: PostKind
  text: string
  name: string
  attachment?: File
}

type InvitationFields = { format?: string; focus?: string; meeting?: string }

function PostComposer({ sport, sports, shared = false, needsName = false, initialKind = 'text', onPublish, onClose }: {
  sport: Sport
  sports: Sport[]
  shared?: boolean
  needsName?: boolean
  initialKind?: ComposerMode
  onPublish: (draft: PostDraft) => Promise<void>
  onClose: () => void
}) {
  const [postSport, setPostSport] = useState(sport)
  const [kind, setKind] = useState<PostKind>(initialKind)
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [invitationDrafts, setInvitationDrafts] = useState<Map<Sport, InvitationFields>>(() => new Map())
  const [attachment, setAttachment] = useState<File>()
  const [previewUrl, setPreviewUrl] = useState<string>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const needsAttachment = kind === 'photo' || kind === 'video'
  const presentation = getSportPresentation(postSport)
  const showInvitationFields = shared && kind === 'invitation'
  const invitation = invitationDrafts.get(postSport)
  const details = showInvitationFields ? [
    [presentation.format, invitation?.format],
    [presentation.focus[0], invitation?.focus],
    [presentation.meeting[0], invitation?.meeting],
  ].flatMap(([label, value]) => value?.trim() ? [`${label} · ${value.trim()}`] : []) : []
  const postText = [text.trim(), details.join('\n')].filter(Boolean).join('\n\n')
  const tooLong = postText.length > 500
  const canPublish = (needsAttachment ? Boolean(attachment) : Boolean(postText)) &&
    !tooLong && (!needsName || name.trim().length >= 2)
  const prompt = showInvitationFields && postSport === 'tennis'
    ? 'Z. B. Doppel am Samstag in Kreuzberg. Wer hat Zeit?'
    : shared && postSport === 'bjj' && kind === 'question' ? 'Z. B. Wie kommt ihr im No-Gi aus der Side Control?' : undefined

  function changeDetail(field: keyof InvitationFields, value: string) {
    setInvitationDrafts(current => new Map(current).set(postSport, { ...current.get(postSport), [field]: value }))
  }

  useEffect(() => {
    if (!shared || kind !== 'photo' || !attachment) return
    const url = URL.createObjectURL(attachment)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [shared, kind, attachment])

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !canPublish) return
    setPending(true)
    setError('')
    try {
      await onPublish({ sport: postSport, kind, text: postText, name: name.trim(), attachment })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Der Beitrag konnte nicht veröffentlicht werden.')
      setPending(false)
    }
  }

  function chooseFile(input: HTMLInputElement) {
    const file = input.files?.[0]
    const allowed = file && (shared ? validCommunityImage(file) :
      file.size <= 24 * 1024 * 1024 && file.type.startsWith(kind === 'photo' ? 'image/' : 'video/'))
    if (file && !allowed) {
      setAttachment(undefined)
      setError(shared ? 'Wähle ein Foto bis 12 MB.' : 'Wähle eine passende Datei bis 24 MB.')
      input.value = ''
      return
    }
    setAttachment(file)
    setError('')
  }

  return (
    <Sheet title={shared && kind === 'question' ? presentation.question : 'Beitrag erstellen'} onClose={onClose} focusEditor={shared}>
      <form className="community-form" onSubmit={publish} aria-busy={pending}>
        {needsName && <label className="community-field">
          Öffentlicher Anzeigename
          <input value={name} onChange={event => setName(event.target.value)} autoComplete="nickname" minLength={2} maxLength={40} required />
        </label>}
        {sports.length > 1 && <label className="community-field">
          Sportart
          <select value={postSport} onChange={(event) => setPostSport(event.target.value)}>
            {sports.map((id) => <option key={id} value={id}>{describeSport(id).label}</option>)}
          </select>
        </label>}
        <div className="community-segments" aria-label="Art des Beitrags">
          {COMPOSER.filter(option => !shared || option.key !== 'video').map(({ key, label, icon: Icon }) => (
            <button
              type="button" key={key} aria-pressed={key === kind}
              onClick={() => { setKind(key); setAttachment(undefined); setError('') }}
            ><Icon size={15} />{label}</button>
          ))}
        </div>
        {shared && kind === 'photo' && <label className="community-field community-photo-picker">
          Foto auswählen
          {attachment && previewUrl && <img src={previewUrl} alt="Vorschau des ausgewählten Fotos" />}
          <input type="file" accept="image/*" onChange={event => chooseFile(event.currentTarget)} required />
        </label>}
        <label className="community-field">
          {kind === 'question' ? 'Deine Frage' : kind === 'invitation' ? 'Wozu lädst du ein?' : shared && kind === 'photo' ? 'Bildunterschrift' : 'Dein Beitrag'}
          <textarea value={text} onChange={event => setText(event.target.value)} rows={4} maxLength={500}
            aria-describedby={tooLong ? 'community-post-limit' : undefined}
            placeholder={prompt ?? (shared ? undefined : 'Was möchtest du teilen?')} required={!needsAttachment && details.length === 0} />
        </label>
        {showInvitationFields && <fieldset className="community-invite-fields">
          <legend>Angaben zur Einladung (freiwillig)</legend>
          <label className="community-field">{presentation.format}
            <select value={invitation?.format ?? ''} onChange={event => changeDetail('format', event.target.value)}>
              <option value="">Auswählen</option>
              {presentation.formats.map(format => <option key={format}>{format}</option>)}
            </select>
          </label>
          <label className="community-field">{presentation.focus[0]}
            <input maxLength={70} value={invitation?.focus ?? ''} placeholder={presentation.focus[1]}
              onChange={event => changeDetail('focus', event.target.value)} />
          </label>
          <label className="community-field">{presentation.meeting[0]}
            <input maxLength={90} value={invitation?.meeting ?? ''} placeholder={presentation.meeting[1]}
              onChange={event => changeDetail('meeting', event.target.value)} />
          </label>
        </fieldset>}
        {needsAttachment && !shared && (
          <label className="community-field">
            {kind === 'photo' ? 'Foto' : 'Video'} auswählen
            <input key={kind} type="file" accept={kind === 'photo' ? 'image/*' : 'video/*'} onChange={event => chooseFile(event.currentTarget)} required />
          </label>
        )}
        {tooLong && <p id="community-post-limit" className="community-form-error community-invite-limit" role="alert">Kürze deine Einladung. Text und Angaben dürfen zusammen bis zu 500 Zeichen lang sein.</p>}
        {error && <p className="community-form-error" role="alert">{error}</p>}
        <div className="community-composer-footer">
          <span className="community-character-count" aria-hidden="true">{postText.length}/500</span>
          <button type="submit" className="community-primary" disabled={pending || !canPublish}>
            <Send size={17} aria-hidden="true" />{pending ? 'Wird veröffentlicht …' : 'Veröffentlichen'}
          </button>
        </div>
      </form>
    </Sheet>
  )
}

type SportFeedProps = CommunityProps & {
  sports?: Sport[]
  onMatch?: (sport: Sport) => void
  showOverview?: boolean
  feedTitle?: string
  shared?: boolean
  roundsPath?: string
  composerMode?: ComposerMode | null
  onCompose?: (mode: ComposerMode) => void
  onCloseComposer?: () => void
  onSharedMessage?: (target: CommunityViewer) => void
  onExitLinkedPost?: () => void
}

function splitPostBody(text: string): { body: string; meta: { label: string; value: string }[] } {
  const lines = text.split('\n').map(line => line.trim())
  const meta: { label: string; value: string }[] = []
  const kept: string[] = []
  for (const line of lines) {
    const match = line.match(/^([A-Za-zÄÖÜäöüß &/-]{2,28})\s*·\s*(.{1,48})$/)
    if (match) meta.push({ label: match[1].trim(), value: match[2].trim() })
    else kept.push(line)
  }
  if (meta.length < 2) return { body: text, meta: [] }
  const body = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  return { body, meta }
}

export function SportFeed(props: SportFeedProps) {
  return props.shared ? <SharedSportFeed {...props} /> : <LocalSportFeed {...props} />
}

function LocalSportFeed({ sport, sports, onNavigate, onMessage, onExplore, onMatch, initialFollowing = [], blocked = [], onFollowingChange, showOverview = true, feedTitle = 'Feed' }: SportFeedProps) {
  const [posts, setPosts] = useLocal<Post[]>('sporty:community-posts-v1', [])
  const [likes, setLikes] = useLocal<string[]>('sporty:community-likes-v1', [])
  const [saved, setSaved] = useLocal<string[]>('sporty:community-saved-v1', [])
  const [followOverrides, setFollowOverrides] = useLocal<Record<string, boolean>>('sporty:community-following-v2', {})
  const [filter, setFilter] = useState<PostFilter>('all')
  const [composer, setComposer] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 3600)
    return () => window.clearTimeout(timeout)
  }, [notice])

  const config = sportConfig(sport)
  const feedSports = sports?.length ? sports : [sport]
  const following = [...new Set([...initialFollowing, ...Object.keys(followOverrides)])].filter(author => followOverrides[author] !== false)
  const demoPosts = feedSports.flatMap((id) => isFeaturedSport(id) ? POSTS[id] : [])
  const timeline = [...posts.filter(post => feedSports.includes(post.sport)), ...demoPosts].filter(post => !blocked.includes(post.author))
  const visible = timeline.filter(post => {
    if (filter === 'following') return following.includes(post.author)
    if (filter === 'saved') return saved.includes(post.id)
    if (filter === 'clips') return post.kind === 'video'
    return true
  })

  function changeFollowing(author: string) {
    setFollowOverrides(current => ({ ...current, [author]: !following.includes(author) }))
    onFollowingChange?.(toggleItem(following, author))
  }

  async function share(post: Post) {
    const title = post.author + ' auf Sporty'
    const url = window.location.href
    try {
      if (navigator.share) {
        await navigator.share({ title, text: post.text, url })
      } else {
        await navigator.clipboard.writeText([title, post.text, url].filter(Boolean).join('\n\n'))
        setNotice('Beitrag kopiert.')
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setNotice('Teilen ist in diesem Browser gerade nicht verfügbar.')
    }
  }

  const destinations = [
    { icon: Users, label: sport === 'tennis' ? 'Mitspielen' : 'Mittrainieren', detail: sport === 'tennis' ? 'Matches in deiner Nähe' : 'Open Mats und Sparring', action: () => onNavigate('matches') },
    { icon: MapPin, label: config.space, detail: 'In deiner Umgebung', action: () => onNavigate('discover') },
    { icon: Trophy, label: 'Turniere', detail: 'Spielpläne, Ergebnisse und Streams', action: () => onExplore ? onExplore('events') : onNavigate('more') },
    { icon: ShoppingBag, label: 'Ausrüstung', detail: 'Secondhand und Shop', action: () => onExplore ? onExplore('market') : onNavigate('more') },
  ]

  return (
    <div className="community">
      {showOverview && !sports && isFeaturedSport(sport) && <section className="community-overview" aria-label="Sportwelt im Überblick">
        <div className="community-destinations">
          {destinations.map(({ icon: Icon, label, detail, action }) => (
            <button key={label} type="button" className="community-destination" onClick={action}>
              <span className="community-destination-icon"><Icon size={20} /></span>
              <span className="community-destination-copy"><strong>{label}</strong><small>{detail}</small></span>
              <ChevronRight className="community-destination-arrow" size={14} />
            </button>
          ))}
        </div>
      </section>}

      <section className="community-timeline" aria-labelledby={'community-timeline-' + sport}>
        <div className="community-section-heading">
          <h2 id={'community-timeline-' + sport}>{feedTitle}</h2>
          <button className="community-secondary" type="button" onClick={() => setComposer(true)}><Plus size={16} /> Beitrag</button>
        </div>
        <div className="community-segments" aria-label="Community-Filter">
          {POST_FILTERS.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>

        {visible.length === 0 && <p className="community-empty">{filter === 'saved' ? 'Deine gespeicherten Beiträge erscheinen hier.' : filter === 'following' ? 'Hier erscheinen Beiträge von Leuten, denen du folgst.' : filter === 'clips' ? 'Hier erscheinen Videos zu deinen Sportarten.' : 'Sei die erste Person, die hier etwas teilt.'}</p>}
        <div className={`community-post-grid ${filter === 'clips' ? 'community-clips' : ''}`}>
          {visible.map(post => {
            const liked = likes.includes(post.id)
            const bookmarked = saved.includes(post.id)
            const followed = following.includes(post.author)
            return (
              <article className="community-post" key={post.id} id={'post-' + post.id}>
                <header className="community-post-header">
                  <Avatar name={post.author} />
                  <div className="community-post-byline">
                    <strong>{post.author}</strong>
                    <span>{post.international && <Globe2 size={12} />}{sports ? describeSport(post.sport).label : post.location} · {post.age}</span>
                  </div>
                  {post.international && <span className="community-tag community-tag--demo">Demo</span>}
                  {!post.own && (
                    <button
                      type="button" className="community-follow" aria-pressed={followed} aria-label={(followed ? 'Entfolge ' : 'Folge ') + post.author}
                      onClick={() => changeFollowing(post.author)}
                    >{followed ? <Check size={15} /> : <UserRoundPlus size={15} />}{followed ? 'Gefolgt' : 'Folgen'}</button>
                  )}
                </header>
                <PostMedia post={post} />
                <div className="community-post-copy">
                  {post.kind === 'question' && <span className="community-tag"><CircleHelp size={14} />Frage</span>}
                  {post.kind === 'invitation' && <span className="community-tag"><Users size={14} />Einladung</span>}
                  {post.video && <span className="community-tag community-tag--demo"><Video size={14} />Demo-Clip</span>}
                  {post.text && <p>{post.text}</p>}
                  {post.kind === 'invitation' && !post.own && (
                    <button type="button" className="community-text-button" onClick={() => onMatch ? onMatch(post.sport) : onNavigate('matches')}>{post.sport === 'tennis' ? 'Matches ansehen' : 'Trainings ansehen'} <ArrowUpRight size={15} /></button>
                  )}
                </div>
                <footer className="community-post-actions">
                  <button type="button" className="community-icon-button community-like" aria-label="Gefällt mir" aria-pressed={liked} onClick={() => setLikes(current => toggleItem(current, post.id))}>
                    <Heart size={19} fill={liked ? 'currentColor' : 'none'} /><span>{post.likes + Number(liked)}</span>
                  </button>
                  {!post.own && <button type="button" className="community-icon-button" aria-label={'Nachricht an ' + post.author} onClick={() => onMessage(post.author)}><MessageCircle size={19} /></button>}
                  <button type="button" className="community-icon-button" aria-label="Beitrag teilen" onClick={() => { void share(post) }}><Send size={18} /></button>
                  <button type="button" className="community-icon-button community-bookmark" aria-label="Beitrag speichern" aria-pressed={bookmarked} onClick={() => setSaved(current => toggleItem(current, post.id))}>
                    <Bookmark size={19} fill={bookmarked ? 'currentColor' : 'none'} />
                  </button>
                </footer>
              </article>
            )
          })}
        </div>
      </section>
      {notice && <p className="community-toast" role="status">{notice}</p>}
      {composer && (
        <PostComposer sport={sport} sports={feedSports} onClose={() => setComposer(false)} onPublish={async draft => {
          const id = newId()
          if (draft.attachment) {
            try {
              await saveAsset(id, draft.attachment)
            } catch {
              throw new Error('Das Medium ließ sich auf diesem Gerät nicht speichern. Versuch es mit einer kleineren Datei.')
            }
          }
          const post: Post = {
            id, sport: draft.sport, kind: draft.kind, text: draft.text,
            author: 'Du', location: 'Berlin', age: 'gerade eben', likes: 0, own: true,
            attachmentId: draft.attachment ? id : undefined,
          }
          setPosts(current => [post, ...current])
          setFilter(post.kind === 'video' && filter === 'clips' ? 'clips' : 'all')
          setComposer(false)
          setNotice('Beitrag veröffentlicht.')
        }} />
      )}
    </div>
  )
}

const postDate = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })
const postAge = new Intl.RelativeTimeFormat('de-DE', { numeric: 'auto', style: 'short' })

function formatPostAge(createdAt: string) {
  const date = new Date(createdAt)
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000))
  if (!Number.isFinite(minutes)) return ''
  if (!minutes) return 'Gerade eben'
  if (minutes < 60) return postAge.format(-minutes, 'minute')
  if (minutes < 1440) return postAge.format(-Math.floor(minutes / 60), 'hour')
  if (minutes < 10080) return postAge.format(-Math.floor(minutes / 1440), 'day')
  return postDate.format(date)
}

function RoundFeedCard({ round }: { round: SharedRound }) {
  const spots = round.openSpots === 1 ? '1 Platz frei' : `${round.openSpots} Plätze frei`
  const availability = round.state === 'cancelled' ? 'Runde abgesagt'
    : !round.upcoming ? 'Termin vorbei'
    : round.openSpots === 0 ? 'Ausgebucht' : spots
  const participation = round.isHost ? 'Deine Runde'
    : round.myStatus === 'accepted' ? 'Du bist dabei'
    : round.myStatus ? requestLabel[round.myStatus] : ''
  const canRequest = !round.isHost && round.upcoming && round.openSpots > 0 &&
    (!round.myStatus || round.myStatus === 'withdrawn')
  return <div className="community-round-card">
    <span className="community-tag"><Users size={14} aria-hidden="true" /> Einladung</span>
    <h3>{round.title}</h3>
    <div className="community-round-facts">
      <span><CalendarDays size={16} aria-hidden="true" /> <time dateTime={round.startsAt}>{shortDate(round.startsAt)} · {timeLabel(round.startsAt)}</time></span>
      <span><MapPin size={16} aria-hidden="true" /> {round.venue}</span>
    </div>
    <div className="community-round-actions">
      <span>{availability}{participation && round.upcoming && ' · ' + participation}</span>
      <a className={canRequest ? "community-secondary" : "community-text-button"} href={roundHref(round.id)}>
        {round.isHost && round.upcoming ? 'Runde verwalten' : canRequest ? 'Platz anfragen' : 'Runde ansehen'}
        <ArrowUpRight size={16} aria-hidden="true" />
      </a>
    </div>
  </div>
}

function linkedPostId() {
  const id = new URLSearchParams(location.search).get('post')
  return id && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ? id : null
}

function animateConfirmedLike(postId: string) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const icon = document.getElementById('post-' + postId)?.querySelector('.community-like svg')
  icon?.animate?.([
    { transform: 'scale(1)' },
    { transform: 'scale(1.18)', offset: 0.4 },
    { transform: 'scale(1)' },
  ], { duration: 240, easing: 'cubic-bezier(.22, 1, .36, 1)' })
}

function SharedNameSheet({ onClose, onSave }: {
  onClose: () => void
  onSave: (name: string) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || name.trim().length < 2) return
    setPending(true)
    setError('')
    try {
      await onSave(name.trim())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Dein Name konnte nicht gespeichert werden.')
      setPending(false)
    }
  }

  return <Sheet title="Anzeigenamen wählen" onClose={onClose}>
    <form className="community-form" onSubmit={submit}>
      <label className="community-field">Öffentlicher Anzeigename
        <input value={name} onChange={event => setName(event.target.value)} autoComplete="nickname" minLength={2} maxLength={40} required />
      </label>
      {error && <p className="community-form-error" role="alert">{error}</p>}
      <button type="submit" className="community-primary" disabled={pending || name.trim().length < 2}>
        {pending ? 'Wird gespeichert …' : 'Weiter'}
      </button>
    </form>
  </Sheet>
}

type ReportReason = 'spam' | 'harassment' | 'other'

function SharedReportSheet({ needsName, onClose, onReport }: {
  needsName: boolean
  onClose: () => void
  onReport: (reason: ReportReason, name: string) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [reason, setReason] = useState<ReportReason>('spam')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || (needsName && name.trim().length < 2)) return
    setPending(true)
    setError('')
    try {
      await onReport(reason, name.trim())
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Die Meldung konnte nicht gesendet werden.')
      setPending(false)
    }
  }

  return <Sheet title="Beitrag melden" onClose={onClose}>
    <form className="community-form" onSubmit={submit}>
      {needsName && <label className="community-field">Öffentlicher Anzeigename
        <input value={name} onChange={event => setName(event.target.value)} autoComplete="nickname" minLength={2} maxLength={40} required />
      </label>}
      <label className="community-field">Grund
        <select value={reason} onChange={event => setReason(event.target.value as ReportReason)}>
          <option value="spam">Spam</option>
          <option value="harassment">Belästigung</option>
          <option value="other">Anderer Grund</option>
        </select>
      </label>
      {error && <p className="community-form-error" role="alert">{error}</p>}
      <button type="submit" className="community-primary" disabled={pending || (needsName && name.trim().length < 2)}>
        {pending ? 'Wird gesendet …' : 'Meldung senden'}
      </button>
    </form>
  </Sheet>
}

function CommentsSheet({ post, viewer, openerRef, onSaveViewer, onSyncCount, onClose }: {
  post: SharedPost
  viewer: CommunityViewer | null
  openerRef: { current: HTMLButtonElement | null }
  onSaveViewer: (name: string) => Promise<void>
  onSyncCount: (postId: string, commentCount: number, bumpRevision?: boolean) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const closingRef = useRef(false)
  const headingId = useId()
  const [comments, setComments] = useState<SharedComment[]>([])
  const [commentCount, setCommentCount] = useState(post.commentCount)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [name, setName] = useState('')
  const [draft, setDraft] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [writeError, setWriteError] = useState('')

  function handleClose() {
    if (closingRef.current) return
    closingRef.current = true
    const node = dialog.current
    if (node?.open) node.close()
    const opener = openerRef.current
    openerRef.current = null
    onClose()
    if (opener?.isConnected) opener.focus({ preventScroll: true })
  }

  useEffect(() => {
    const node = dialog.current
    if (!node) return
    if (!node.open) node.showModal()
    return () => {
      if (node.open) node.close()
      const opener = openerRef.current
      if (opener) {
        openerRef.current = null
        if (opener.isConnected) opener.focus({ preventScroll: true })
      }
    }
  }, [openerRef])

  useEffect(() => {
    const abort = new AbortController()
    setLoading(true)
    setLoadError('')
    void communityRequest<SharedCommentsResponse>(`/posts/${post.id}/comments`, { signal: abort.signal })
      .then(data => {
        if (abort.signal.aborted) return
        setComments(data.comments)
        setCommentCount(data.commentCount)
        onSyncCount(post.id, data.commentCount)
        setLoading(false)
      })
      .catch(reason => {
        if (abort.signal.aborted) return
        setLoadError(reason instanceof Error ? reason.message : 'Kommentare konnten nicht geladen werden.')
        setLoading(false)
      })
    return () => abort.abort()
  }, [post.id, reload])

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (submitting || !text || (!viewer && name.trim().length < 2)) return
    setSubmitting(true)
    setWriteError('')
    try {
      if (!viewer) await onSaveViewer(name.trim())
      const response = await communityRequest<{ comment: SharedComment; commentCount: number }>(
        `/posts/${post.id}/comments`,
        { method: 'POST', body: { text } },
      )
      setDraft('')
      setComments(current => [...current.filter(item => item.id !== response.comment.id), response.comment].slice(-50))
      setCommentCount(response.commentCount)
      onSyncCount(post.id, response.commentCount, true)
      requestAnimationFrame(() => {
        if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
      })
    } catch (reason) {
      setWriteError(reason instanceof Error ? reason.message : 'Der Kommentar konnte nicht gesendet werden.')
    } finally {
      setSubmitting(false)
    }
  }

  async function deleteComment(commentId: string) {
    if (deletingId) return
    setDeletingId(commentId)
    setWriteError('')
    try {
      const response = await communityRequest<{ ok: boolean; commentCount: number }>(
        `/posts/${post.id}/comments/${commentId}`,
        { method: 'DELETE' },
      )
      setComments(current => current.filter(item => item.id !== commentId))
      setCommentCount(response.commentCount)
      onSyncCount(post.id, response.commentCount, true)
    } catch (reason) {
      setWriteError(reason instanceof Error ? reason.message : 'Der Kommentar konnte nicht gelöscht werden.')
    } finally {
      setDeletingId('')
    }
  }

  return (
    <dialog
      ref={dialog}
      className="community-sheet community-comments-sheet"
      aria-labelledby={headingId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={event => { event.preventDefault(); handleClose() }}
      onClose={handleClose}
      onClick={event => {
        if (event.currentTarget !== event.target) return
        const rect = event.currentTarget.getBoundingClientRect()
        const inside = rect.top <= event.clientY && event.clientY <= rect.bottom &&
          rect.left <= event.clientX && event.clientX <= rect.right
        if (!inside) handleClose()
      }}
    >
      <div className="community-comments-inner">
        <header className="community-sheet-header community-comments-header">
          <h2 id={headingId}>Kommentare ({commentCount})</h2>
          <button
            type="button"
            className="community-icon-button"
            aria-label="Kommentare schließen"
            onClick={handleClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="community-comments-list" ref={listRef}>
          {loading && <p className="community-comments-state" role="status">Kommentare werden geladen …</p>}
          {!loading && loadError && (
            <div className="community-feed-error community-comments-error">
              <p role="alert">{loadError}</p>
              <button type="button" className="community-secondary" onClick={() => setReload(value => value + 1)}>
                Erneut versuchen
              </button>
            </div>
          )}
          {!loading && !loadError && comments.length === 0 && (
            <p className="community-comments-state community-comments-empty">Noch keine Kommentare.</p>
          )}
          {!loading && !loadError && commentCount > comments.length && (
            <p className="community-comments-note">Die neuesten {comments.length} von {commentCount} Kommentaren</p>
          )}
          {!loading && !loadError && comments.length > 0 && (
            <ul className="community-comments-items">
              {comments.map(comment => (
                <li key={comment.id} className="community-comment">
                  <Avatar name={comment.author} />
                  <div className="community-comment-body">
                    <div className="community-comment-meta">
                      <a className="community-author-link" href={communityProfilePath(comment.authorId)}>{comment.author}</a>
                      <time dateTime={comment.createdAt}>{formatPostAge(comment.createdAt)}</time>
                    </div>
                    <p className="community-comment-text">{comment.text}</p>
                  </div>
                  {comment.own && (
                    <button
                      type="button"
                      className="community-icon-button community-comment-delete"
                      aria-label="Kommentar löschen"
                      title="Kommentar löschen"
                      disabled={deletingId === comment.id}
                      onClick={() => void deleteComment(comment.id)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        <form className="community-comments-composer" onSubmit={submitComment} aria-busy={submitting}>
          {writeError && <p className="community-form-error" role="alert">{writeError}</p>}
          {!viewer && (
            <label className="community-field">
              Öffentlicher Anzeigename
              <input
                value={name}
                onChange={event => setName(event.target.value)}
                autoComplete="nickname"
                minLength={2}
                maxLength={40}
                required
                disabled={submitting}
              />
            </label>
          )}
          <div className="community-comments-composer-row">
            <input
              type="text"
              className="community-comment-input"
              value={draft}
              onChange={event => setDraft(event.target.value)}
              placeholder="Öffentlich kommentieren …"
              aria-label="Öffentlich kommentieren"
              maxLength={500}
              enterKeyHint="send"
              disabled={submitting}
            />
            <button
              type="submit"
              className="community-primary community-comment-submit"
              disabled={submitting || !draft.trim() || (!viewer && name.trim().length < 2)}
            >
              {submitting ? 'Sendet …' : 'Senden'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  )
}

function SharedSportFeed({ sport, sports, onNavigate, onMatch, onSharedMessage, onExitLinkedPost, feedTitle = 'Feed', composerMode, onCompose, onCloseComposer, roundsPath }: SportFeedProps) {
  const [posts, setPosts] = useState<SharedPost[]>([])
  const [viewer, setViewer] = useState<CommunityViewer | null>(null)
  const [saved, setSaved] = useLocal<string[]>('sporty:shared-saved-posts-v1', [])
  const [savedOnly, setSavedOnly] = useState(readSavedFeedPreference)
  const [olderSaved, setOlderSaved] = useState<SharedPost[]>([])
  const [postId, setPostId] = useState(linkedPostId)
  const [optionsPost, setOptionsPost] = useState<SharedPost | null>(null)
  const [commentsPost, setCommentsPost] = useState<SharedPost | null>(null)
  const commentsOpener = useRef<HTMLButtonElement | null>(null)
  const [nameForLike, setNameForLike] = useState<SharedPost | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SharedPost | null>(null)
  const [reportTarget, setReportTarget] = useState<SharedPost | null>(null)
  const [pendingId, setPendingId] = useState('')
  const [ready, setReady] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [hasNewPosts, setHasNewPosts] = useState(false)
  const knownPosts = useRef(new Set<string>())
  const [savedLoaded, setSavedLoaded] = useState('')
  const [savedError, setSavedError] = useState(false)
  const [likeError, setLikeError] = useState<{ id: string; liked: boolean; message: string } | null>(null)
  const [shareLink, setShareLink] = useState('')
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  const revision = useRef(0)
  const feedSports = sports?.length ? sports : [sport]
  const feedPath = communityFeedPath(feedSports)
  const savedIds = savedOnly && !postId ? saved.filter(id => !posts.some(post => post.id === id)).join(',') : ''

  useEffect(() => {
    let flight: AbortController | undefined
    let loaded = false
    function load(background = false) {
      if (document.visibilityState === 'hidden') return
      flight?.abort()
      flight = new AbortController()
      const { signal } = flight
      const snapshot = revision.current
      const request = postId
        ? communityRequest<{ post: SharedPost; viewer: CommunityViewer | null }>('/posts/' + postId, { signal })
          .then(result => ({ posts: [result.post], viewer: result.viewer }))
        : communityRequest<{ posts: SharedPost[]; viewer: CommunityViewer | null }>(feedPath, { signal })
      void request.then(result => {
        if (signal.aborted || snapshot !== revision.current) return
        if (background && loaded && !postId) {
          const latest = new Map(result.posts.map(post => [post.id, post]))
          setHasNewPosts(result.posts.some(post => !knownPosts.current.has(post.id)))
          setPosts(current => current.flatMap(post => latest.get(post.id) ?? []))
        } else {
          knownPosts.current = new Set(result.posts.map(post => post.id))
          setHasNewPosts(false)
          setPosts(result.posts)
        }
        loaded = true
        setViewer(result.viewer)
        setLoadError('')
        setReady(true)
      }).catch(reason => {
        if (!signal.aborted && snapshot === revision.current) {
          setLoadError(reason instanceof Error ? reason.message : 'Der Feed konnte nicht geladen werden.')
          setReady(true)
        }
      }).finally(() => {
        if (!signal.aborted) {
          flight = undefined
          setRefreshing(false)
        }
      })
    }
    const checkForUpdates = () => { if (!flight) load(true) }
    load()
    const timer = window.setInterval(checkForUpdates, 30_000)
    document.addEventListener('visibilitychange', checkForUpdates)
    return () => {
      flight?.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', checkForUpdates)
    }
  }, [feedPath, postId, refresh])

  useEffect(() => {
    if (!savedIds) return
    const abort = new AbortController()
    void Promise.allSettled(savedIds.split(',').map(id =>
      communityRequest<{ post: SharedPost }>('/posts/' + encodeURIComponent(id), { signal: abort.signal }),
    )).then(results => {
      if (abort.signal.aborted) return
      const available = results.flatMap(result => result.status === 'fulfilled' ? [result.value.post] : [])
      setOlderSaved(available)
      setSavedError(results.some(result => result.status === 'rejected' &&
        (!(result.reason instanceof CommunityError) || result.reason.status !== 404)))
      setSavedLoaded(savedIds)
    })
    return () => abort.abort()
  }, [savedIds, refresh])

  const pinnedLoaded = Boolean(postId && posts.some(post => post.id === postId))
  useEffect(() => {
    if (pinnedLoaded) document.getElementById('post-' + postId)?.scrollIntoView({ block: 'start' })
  }, [postId, pinnedLoaded])

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 3500)
    return () => window.clearTimeout(timeout)
  }, [notice])

  function refreshFeed() {
    setRefreshing(true)
    setRefresh(value => value + 1)
  }

  function bookmark(post: SharedPost, bookmarked: boolean) {
    setSaved(current => toggleItem(current, post.id).slice(-50))
    setNotice(bookmarked ? 'Aus Gespeichert entfernt.' : 'Beitrag gespeichert.')
  }

  function exitLinkedPost() {
    const url = new URL(location.href)
    url.searchParams.delete('post')
    history.replaceState(null, '', url.href)
    setPostId(null)
    onExitLinkedPost?.()
  }

  async function updateViewer(name: string) {
    const profile = await saveCommunityProfile(name)
    revision.current += 1
    setViewer(profile)
  }

  function syncCommentCount(targetPostId: string, commentCount: number, bumpRevision = false) {
    if (bumpRevision) revision.current += 1
    const update = (current: SharedPost[]) =>
      current.some(item => item.id === targetPostId && item.commentCount !== commentCount)
        ? current.map(item => item.id === targetPostId ? { ...item, commentCount } : item)
        : current
    setPosts(update)
    setOlderSaved(update)
    setCommentsPost(current => current && current.id === targetPostId && current.commentCount !== commentCount
      ? { ...current, commentCount }
      : current)
  }

  function openComments(post: SharedPost, trigger: HTMLButtonElement) {
    commentsOpener.current = trigger
    setCommentsPost(post)
  }

  function chooseFilter(saved: boolean) {
    setSavedOnly(saved)
    saveFeedPreference(saved)
  }

  async function publish(draft: PostDraft) {
    if (draft.kind === 'video') throw new Error('Wähle einen Textbeitrag oder ein Foto.')
    const kind: SharedPostKind = draft.kind
    const image = draft.attachment ? await encodeCommunityImage(draft.attachment) : undefined
    if (!viewer) await updateViewer(draft.name)
    const { post } = await communityRequest<{ post: SharedPost }>('/posts', {
      method: 'POST', body: { sport: draft.sport, kind, text: draft.text, image },
    })
    revision.current += 1
    if (postId) exitLinkedPost()
    knownPosts.current.add(post.id)
    setPosts(current => [post, ...current.filter(item => item.id !== post.id)])
    setReady(true)
    setLoadError('')
    setSavedOnly(false)
    onCloseComposer?.()
    setNotice('Beitrag veröffentlicht.')
  }

  async function setLike(post: SharedPost, liked = !post.liked) {
    if (pendingId) return
    setPendingId(post.id)
    setLikeError(null)
    try {
      const change = await communityRequest<{ likes: number; liked: boolean }>('/posts/' + post.id + '/like', {
        method: 'PATCH', body: { liked },
      })
      revision.current += 1
      const update = (current: SharedPost[]) => current.map(item => item.id === post.id ? { ...item, ...change } : item)
      setPosts(update)
      setOlderSaved(update)
      if (change.liked && !post.liked) animateConfirmedLike(post.id)
    } catch (reason) {
      setLikeError({ id: post.id, liked, message: reason instanceof Error ? reason.message : 'Die Reaktion konnte nicht gespeichert werden.' })
    } finally {
      setPendingId('')
    }
  }

  async function removePost(post: SharedPost) {
    if (pendingId) return
    setPendingId(post.id)
    setActionError('')
    try {
      await communityRequest<{ ok: boolean }>('/posts/' + post.id, { method: 'DELETE' })
      revision.current += 1
      if (postId === post.id) exitLinkedPost()
      setPosts(current => current.filter(item => item.id !== post.id))
      setOlderSaved(current => current.filter(item => item.id !== post.id))
      setSaved(current => current.filter(id => id !== post.id))
      setDeleteTarget(null)
      setNotice('Beitrag gelöscht.')
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Der Beitrag konnte nicht gelöscht werden.')
    } finally {
      setPendingId('')
    }
  }

  async function sharePost(post: SharedPost) {
    const url = new URL('/', location.origin)
    url.searchParams.set('post', post.id)
    try {
      if (navigator.share) await navigator.share({ title: post.author + ' auf Sporty', url: url.href })
      else {
        await navigator.clipboard.writeText(url.href)
        setNotice('Beitragslink kopiert.')
      }
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) setShareLink(url.href)
    }
  }

  const visible = postId ? posts.filter(post => post.id === postId)
    : savedOnly
    ? [...posts, ...olderSaved.filter(post => !posts.some(item => item.id === post.id))]
      .filter(post => saved.includes(post.id) && (sports || post.sport === sport))
    : posts.filter(post => feedSports.includes(post.sport))
  const savedLoading = Boolean(savedIds && savedLoaded !== savedIds)
  const savedFailed = savedOnly && Boolean(savedIds) && !savedLoading && savedError
  const emptySport = feedSports.length === 1 ? feedSports[0] : null
  const emptyWorld = emptySport ? getSportPresentation(emptySport) : null
  const emptyAction: { hint: string; label: string; mode: ComposerMode } = emptySport === 'tennis'
    ? { hint: 'Such jemanden fürs Einzel oder Doppel.', label: 'Spielpartner suchen', mode: 'invitation' }
    : emptySport === 'bjj'
      ? { hint: 'Frag nach einer Technik, die du gerade übst.', label: 'Technikfrage stellen', mode: 'question' }
      : { hint: emptyWorld?.firstPost ?? 'Teil ein Foto oder erzähl von deinem letzten Training.', label: 'Beitrag schreiben', mode: 'text' }

  return <div className="community community-shared">
    <section className="community-timeline" aria-labelledby={'community-timeline-' + sport}>
      <h2 className="sr-only" id={'community-timeline-' + sport}>{feedTitle}</h2>
      {!postId && <div className="community-feed-filters">
        <div className="community-feed-segments" role="group" aria-label="Feed-Filter">
          <button type="button" aria-pressed={!savedOnly} onClick={() => chooseFilter(false)}>Neu</button>
          <button type="button" aria-pressed={savedOnly} onClick={() => chooseFilter(true)}><Bookmark size={15} aria-hidden="true" /> Gespeichert</button>
        </div>
        <button type="button" className="community-icon-button community-shared-refresh"
          aria-label="Feed aktualisieren" title="Feed aktualisieren" disabled={refreshing} aria-busy={refreshing} onClick={refreshFeed}>
          <RotateCw size={17} aria-hidden="true" />
        </button>
      </div>}
      {postId && <div className="community-post-detail-bar">
        <button className="community-back-button" type="button" onClick={exitLinkedPost} aria-label="Zurück zum Feed">
          <ArrowLeft size={20} aria-hidden="true" />
          <span>Beitrag</span>
        </button>
      </div>}
      {hasNewPosts && !savedOnly && !postId && !loadError && <button type="button" className="community-secondary community-new-posts"
        disabled={refreshing} onClick={refreshFeed}>Neue Beiträge anzeigen</button>}
      {(loadError || savedFailed) && <div className="community-feed-error">
        <p role="alert">{loadError || 'Einige gespeicherte Beiträge konnten nicht geladen werden.'}</p>
        <button type="button" className="community-secondary" disabled={refreshing} onClick={refreshFeed}>
          {refreshing ? 'Wird geladen …' : 'Erneut versuchen'}
        </button>
      </div>}
      {(!ready || savedLoading) && <p className="community-feed-loading" role="status">
        {savedLoading ? 'Gespeicherte Beiträge werden geladen …' : 'Beiträge werden geladen …'}
      </p>}
      <span className="sr-only" role="status">{refreshing ? 'Feed wird aktualisiert …' : hasNewPosts && !savedOnly ? 'Neue Beiträge verfügbar.' : ''}</span>
      {ready && !loadError && !savedFailed && !savedLoading && !visible.length && <section className="community-shared-empty">
        <div className="community-empty-copy">
          <h3>{postId ? 'Beitrag nicht verfügbar' : savedOnly ? 'Noch nichts gespeichert' : 'Noch keine Beiträge'}</h3>
          {savedOnly && !postId ? <>
            <p>Markiere Beiträge mit dem Lesezeichen, um sie hier wiederzufinden.</p>
            <button className="community-text-button" type="button" onClick={() => chooseFilter(false)}>Zu den Beiträgen</button>
          </> : !postId && <>
            <p>{emptyAction.hint}</p>
            {onCompose && <button type="button" className="community-primary" onClick={() => onCompose(emptyAction.mode)}>{emptyAction.label}</button>}
          </>}
        </div>
      </section>}
      <div className="community-post-grid">
        {visible.map(post => {
          const bookmarked = saved.includes(post.id)
          const canPlanRound = post.kind === 'invitation' && roundsPath && isCoreRoundSport(post.sport)
          const planUrl = canPlanRound ? new URL(roundsPath, window.location.origin) : null
          planUrl?.searchParams.set('sport', post.sport)
          const parsedBody = post.text ? splitPostBody(post.text) : { body: '', meta: [] }
          return <article className="community-post" key={post.id} id={'post-' + post.id}>
            <header className="community-post-header">
              <Avatar name={post.author} />
              <div className="community-post-byline">
                <strong><a className="community-author-link" href={communityProfilePath(post.authorId)}>{post.author}</a></strong>
                <span className="community-post-sport">
                  {hasCustomSportIcon(post.sport) && <SportIcon sport={post.sport} size={13} />}
                  {describeSport(post.sport).label} · <time dateTime={post.createdAt}>{formatPostAge(post.createdAt)}</time>
                </span>
              </div>
              <button type="button" className="community-icon-button" aria-label="Beitragsoptionen" title="Beitragsoptionen" aria-haspopup="dialog"
                onClick={() => setOptionsPost(post)}><Ellipsis size={22} strokeWidth={1.7} /></button>
            </header>
            {post.mediaUrl && <a className="community-post-media" href={post.mediaUrl} target="_blank" rel="noopener" aria-label="Originalfoto öffnen (neuer Tab)">
              <img src={post.mediaUrl} alt="Foto zum Beitrag" loading={post.id === visible[0].id ? 'eager' : 'lazy'} decoding="async" />
            </a>}
            {post.round && <RoundFeedCard round={post.round} />}
            {!post.round && !post.mediaUrl && (post.text || post.kind === 'invitation') && <div className="community-post-copy">
              {post.kind === 'question' && <span className="community-tag"><CircleHelp size={14} />Frage</span>}
              {post.kind === 'invitation' && <span className="community-tag"><Users size={14} />Einladung</span>}
              {parsedBody.body && <p>{parsedBody.body}</p>}
              {parsedBody.meta.length > 0 && <ul className="community-meta-pills" aria-label="Details">
                {parsedBody.meta.map((entry, index) => (
                  <li key={`${entry.label}-${index}`} className="community-meta-pill" title={`${entry.label}: ${entry.value}`}>
                    {entry.value}
                  </li>
                ))}
              </ul>}
              {post.kind === 'invitation' && <div className="community-invite-actions">
                <button type="button" className="community-pill-action" onClick={() => onMatch ? onMatch(post.sport) : onNavigate('matches')}>
                  {post.sport === 'tennis' ? 'Tennisrunden ansehen' : post.sport === 'bjj' ? 'Open Mats ansehen' : 'Runden ansehen'} <ArrowUpRight size={15} />
                </button>
                {planUrl && <a className="community-text-button" href={withRoundsReturn(planUrl.href, post.sport)}>
                  <CalendarPlus size={15} aria-hidden="true" /> Runde planen
                </a>}
              </div>}
            </div>}
            <footer className="community-post-actions">
              <button type="button" className="community-icon-button community-like" aria-label="Gefällt mir" title="Gefällt mir" aria-pressed={post.liked}
                aria-disabled={pendingId === post.id} aria-busy={pendingId === post.id}
                onClick={() => viewer ? void setLike(post) : setNameForLike(post)}>
                <Heart size={20} fill={post.liked ? 'currentColor' : 'none'} />
                <span className="community-like-count">{post.likes || ''}</span>
              </button>
              <button
                type="button"
                className="community-icon-button community-comment-trigger"
                aria-label={post.commentCount ? `Kommentare (${post.commentCount})` : 'Kommentare öffnen'}
                title="Kommentare"
                aria-haspopup="dialog"
                aria-expanded={commentsPost?.id === post.id}
                onClick={event => openComments(post, event.currentTarget)}
              >
                <MessageCircle size={19} aria-hidden="true" />
                <span className="community-comment-count">{post.commentCount || ''}</span>
              </button>
              <button type="button" className="community-icon-button" aria-label="Beitrag teilen" title="Beitrag teilen" onClick={() => { void sharePost(post) }}><Send size={18} /></button>
              <button type="button" className="community-icon-button community-bookmark" aria-label="Beitrag speichern" title={bookmarked ? 'Aus Gespeichert entfernen' : 'Beitrag speichern'} aria-pressed={bookmarked}
                onClick={() => bookmark(post, bookmarked)}><Bookmark size={19} fill={bookmarked ? 'currentColor' : 'none'} /></button>
            </footer>
            {likeError?.id === post.id && <div className="community-feed-error community-post-error">
              <p role="alert">{likeError.message}</p>
              <button type="button" className="community-secondary" disabled={Boolean(pendingId)} onClick={() => void setLike(post, likeError.liked)}>Erneut versuchen</button>
            </div>}
            {post.mediaUrl && post.text && <div className="community-post-copy community-photo-caption"><p>{post.text}</p></div>}
          </article>
        })}
      </div>
    </section>
    <div className="community-feedback-region" role="status" aria-atomic="true">
      {notice && <p className="community-toast community-feedback-toast"><Check size={16} aria-hidden="true" />{notice}</p>}
    </div>
    {shareLink && <Sheet title="Beitrag teilen" onClose={() => setShareLink('')}>
      <div className="community-form">
        <label className="community-field">Link zum Beitrag
          <input readOnly value={shareLink} onFocus={event => event.currentTarget.select()} />
        </label>
      </div>
    </Sheet>}
    {composerMode && onCloseComposer && <PostComposer sport={sport} sports={feedSports} shared needsName={!viewer}
      initialKind={composerMode} onClose={onCloseComposer} onPublish={publish} />}
    {optionsPost && <Sheet title="Beitragsoptionen" onClose={() => setOptionsPost(null)}>
      <div className="community-form">
        {!optionsPost.own && onSharedMessage && (
          <button type="button" className="community-option" onClick={() => {
            const target = { id: optionsPost.authorId, name: optionsPost.author }
            setOptionsPost(null)
            onSharedMessage(target)
          }}>
            <MessageCircle size={18} aria-hidden="true" /> Nachricht an {optionsPost.author}
          </button>
        )}
        <button type="button" className="community-option" onClick={() => {
          setOptionsPost(null)
          if (optionsPost.own) { setActionError(''); setDeleteTarget(optionsPost) }
          else setReportTarget(optionsPost)
        }}>{optionsPost.own ? <><Trash2 size={18} aria-hidden="true" /> Beitrag löschen</> : <><Flag size={18} aria-hidden="true" /> Beitrag melden</>}</button>
      </div>
    </Sheet>}
    {commentsPost && (
      <CommentsSheet
        key={commentsPost.id}
        post={commentsPost}
        viewer={viewer}
        openerRef={commentsOpener}
        onSaveViewer={updateViewer}
        onSyncCount={syncCommentCount}
        onClose={() => setCommentsPost(null)}
      />
    )}
    {nameForLike && <SharedNameSheet onClose={() => setNameForLike(null)} onSave={async name => {
      await updateViewer(name)
      setNameForLike(null)
      await setLike(nameForLike)
    }} />}
    {reportTarget && <SharedReportSheet needsName={!viewer} onClose={() => setReportTarget(null)} onReport={async (reason, name) => {
      if (!viewer) await updateViewer(name)
      await communityRequest('/posts/' + reportTarget.id + '/report', { method: 'POST', body: { reason } })
      setReportTarget(null)
      setNotice('Meldung gesendet.')
    }} />}
    {deleteTarget && <Sheet title="Beitrag löschen" onClose={() => { setDeleteTarget(null); setActionError('') }}>
      <div className="community-form">
        <p>Der Beitrag wird für alle aus dem Feed entfernt.</p>
        {actionError && <p className="community-form-error" role="alert">{actionError}</p>}
        <button type="button" className="community-primary" disabled={pendingId === deleteTarget.id}
          onClick={() => { void removePost(deleteTarget) }}>{pendingId ? 'Wird gelöscht …' : 'Beitrag löschen'}</button>
      </div>
    </Sheet>}
  </div>
}

function dateKey(date: Date) {
  const parts = localDate.formatToParts(date)
  const field = (name: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === name)?.value
  return [field('year'), field('month'), field('day')].join('-')
}

function timestamp(dateTime: string) {
  const utc = new Date(dateTime + ':00Z')
  const name = berlinOffset.formatToParts(utc).find(part => part.type === 'timeZoneName')?.value
  const values = name?.match(/GMT([+-])(\d{2}):(\d{2})/)
  const minutes = values ? (Number(values[2]) * 60 + Number(values[3])) * (values[1] === '-' ? -1 : 1) : 0
  return new Date(utc.getTime() - minutes * 60_000).toISOString()
}

function demoDate(days: number, time: string) {
  const today = new Date(dateKey(new Date()) + 'T12:00:00Z')
  today.setUTCDate(today.getUTCDate() + days)
  return timestamp(dateKey(today) + 'T' + time)
}

function initialMatches(): MatchState {
  return {
    matches: [
      { id: 'tennis-sunset', sport: 'tennis', title: 'Feierabend-Doppel', format: 'Doppel', level: 'Intermediate', location: 'Kreuzberg Courts', district: 'Berlin-Kreuzberg', distance: 3.2, start: demoDate(1, '18:30'), duration: 90, slots: 1, host: 'Jonas Weber', policy: 'open' },
      { id: 'tennis-singles', sport: 'tennis', title: 'Einzel am Mittag', format: 'Einzel', level: 'LK 14–20', location: 'Tennisanlage Volkspark', district: 'Berlin-Wilmersdorf', distance: 7.6, start: demoDate(3, '12:00'), duration: 60, slots: 1, host: 'Mila Hart', policy: 'approval' },
      { id: 'tennis-host', sport: 'tennis', title: 'Einsteiger-Training', format: 'Training', level: 'Anfänger', location: 'Court am Park', district: 'Berlin-Mitte', distance: 1.8, start: demoDate(5, '17:30'), duration: 60, slots: 2, host: 'Du', policy: 'approval', own: true, request: 'pending' },
      { id: 'bjj-open', sport: 'bjj', title: 'Open Mat am Mittag', format: 'Open Mat', level: 'Alle Level', location: 'Matte Neukölln', district: 'Berlin-Neukölln', distance: 4.4, start: demoDate(1, '13:00'), duration: 90, slots: 5, host: 'Leo Fischer', policy: 'open' },
      { id: 'bjj-nogi', sport: 'bjj', title: 'No-Gi Sparring', format: 'No-Gi', level: 'Blaugurt', location: 'Northside Grappling', district: 'Berlin-Pankow', distance: 8.8, start: demoDate(3, '19:00'), duration: 75, slots: 3, host: 'Samir Lopes', policy: 'approval' },
      { id: 'bjj-host', sport: 'bjj', title: 'Gi Basics und Drills', format: 'Gi', level: 'Weißgurt', location: 'Kreuzberg Mattenclub', district: 'Berlin-Kreuzberg', distance: 3.1, start: demoDate(5, '17:00'), duration: 60, slots: 4, host: 'Du', policy: 'approval', own: true, request: 'pending' },
    ],
    participation: {},
    reminders: [],
    notified: [],
  }
}

function escapeCalendar(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[;,]/g, character => '\\' + character)
}

function calendarDate(value: string | Date) {
  return new Date(value).toISOString().replace(/-|:|\.\d{3}/g, '')
}

function calendarEnd(match: Match) {
  return new Date(new Date(match.start).getTime() + match.duration * 60_000)
}

function foldCalendarLine(line: string) {
  const encoder = new TextEncoder()
  let result = ''
  let bytes = 0
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > 75) {
      result += '\r\n '
      bytes = 1
    }
    result += char
    bytes += size
  }
  return result
}

function downloadCalendar(match: Match) {
  const fields = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sporty//Termine//DE', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:' + match.id + '@sporty-demo', 'DTSTAMP:' + calendarDate(new Date()),
    'DTSTART:' + calendarDate(match.start), 'DTEND:' + calendarDate(calendarEnd(match)),
    'SUMMARY:' + escapeCalendar(match.title), 'LOCATION:' + escapeCalendar(match.location + ', ' + match.district),
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:' + escapeCalendar(match.title),
    'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ]
  const url = URL.createObjectURL(new Blob([fields.map(foldCalendarLine).join('\r\n')], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'sporty-' + match.id + '.ics'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function googleCalendar(match: Match) {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: match.title,
    dates: calendarDate(match.start) + '/' + calendarDate(calendarEnd(match)),
    location: match.location + ', ' + match.district,
    ctz: BERLIN_ZONE,
  })
  return 'https://calendar.google.com/calendar/render?' + params.toString()
}

function MatchComposer({ sport, onCreate, onClose }: { sport: Sport; onCreate: (match: Match) => void; onClose: () => void }) {
  const config = sportConfig(sport)

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const value = (name: string) => String(fields.get(name) ?? '').trim()
    if (!value('title') || !value('location') || !value('date')) return
    const start = timestamp(value('date'))
    const instant = new Date(start)
    const berlinDateTime = dateKey(instant) + 'T' + berlinTime.format(instant)
    if (berlinDateTime !== value('date') || instant.getTime() <= Date.now()) {
      const input = event.currentTarget.elements.namedItem('date') as HTMLInputElement
      input.setCustomValidity('Wähle eine gültige Uhrzeit in der Zukunft.')
      input.reportValidity()
      return
    }
    onCreate({
      id: newId(), sport, title: value('title'), format: value('format'), level: value('level'),
      location: value('location'), district: value('district') || 'Berlin',
      distance: null, start, duration: Number(value('duration')), slots: Number(value('slots')),
      host: 'Du', policy: value('policy') === 'approval' ? 'approval' : 'open', own: true,
    })
  }

  return (
    <Sheet title={config.activity + ' erstellen'} onClose={onClose}>
      <form className="community-form" onSubmit={publish}>
        <label className="community-field">Titel<input name="title" maxLength={75} required placeholder={sport === 'tennis' ? 'Feierabend-Doppel' : 'Open Mat am Sonntag'} /></label>
        <div className="community-form-grid">
          <label className="community-field">Format<select name="format">{config.formats.map(format => <option key={format}>{format}</option>)}</select></label>
          <label className="community-field">Level<select name="level">{config.levels.map(level => <option key={level}>{level}</option>)}</select></label>
          <label className="community-field">Treffpunkt<input name="location" maxLength={100} placeholder="Name der Anlage" required /></label>
          <label className="community-field">Stadtteil<input name="district" maxLength={80} placeholder="Berlin" /></label>
        </div>
        <label className="community-field">Datum und Uhrzeit (Berlin)<input name="date" type="datetime-local" min={dateKey(new Date()) + 'T00:00'} defaultValue={dateKey(new Date(demoDate(1, '18:00'))) + 'T18:00'} onChange={event => event.currentTarget.setCustomValidity('')} required /></label>
        <div className="community-form-grid">
          <label className="community-field">Dauer<select name="duration" defaultValue={60}><option value="45">45 Min.</option><option value="60">60 Min.</option><option value="90">90 Min.</option><option value="120">2 Std.</option></select></label>
          <label className="community-field">Freie Plätze<input type="number" name="slots" min={1} max={50} defaultValue={1} required /></label>
        </div>
        <label className="community-field">Teilnahme<select name="policy"><option value="open">Offen für alle</option><option value="approval">Mit Bestätigung</option></select></label>
        <button type="submit" className="community-primary"><Plus size={17} />{config.activity} veröffentlichen</button>
      </form>
    </Sheet>
  )
}

function MatchCard({
  match, status, hasReminder, onParticipate, onCalendar, onRequest, onMessage,
}: {
  match: Match
  status?: 'joined' | 'pending'
  hasReminder: boolean
  onParticipate: () => void
  onCalendar: () => void
  onRequest: (decision: 'accepted' | 'declined') => void
  onMessage: (name: string) => void
}) {
  const start = new Date(match.start)
  const remaining = Math.max(0, match.slots - Number(status === 'joined') - Number(match.request === 'accepted'))
  const isConfirmed = match.own || status === 'joined'
  const canJoin = !match.own && remaining > 0 && !status && start.getTime() > Date.now()

  return (
    <article className="community-match">
      <div className="community-match-heading">
        <div className="community-match-types"><span className="community-tag">{match.format}</span><span>{match.level}</span></div>
        <span className="community-match-policy">{match.own ? 'Dein Termin' : match.policy === 'approval' ? 'Mit Bestätigung' : 'Offen'}</span>
      </div>
      <h3>{match.title}</h3>
      <p className="community-match-detail"><CalendarDays size={16} />{berlinDay.format(start)} · {berlinTime.format(start)} Uhr · {match.duration} Min.</p>
      <p className="community-match-detail"><MapPin size={16} />{match.location} · {match.district}{match.distance === null ? '' : ' · ' + match.distance.toLocaleString('de-DE') + ' km'}</p>
      <div className="community-match-host">
        <Avatar name={match.host} />
        <span>{match.host === 'Du' ? 'Du bist Gastgeber' : match.host}</span>
        {match.host !== 'Du' && <button type="button" className="community-icon-button" aria-label={'Nachricht an ' + match.host} onClick={() => onMessage(match.host)}><MessageCircle size={17} /></button>}
        <span className="community-match-slots">{remaining === 1 ? '1 Platz frei' : remaining + ' Plätze frei'}</span>
      </div>
      {match.request && (
        <div className="community-match-request">
          <div><strong>{match.request === 'pending' ? 'Anfrage von Alex Berger' : match.request === 'accepted' ? 'Alex Berger nimmt teil' : 'Anfrage von Alex abgelehnt'}</strong><span>Demo-Anfrage</span></div>
          {match.request === 'pending' && (
            <div className="community-request-actions">
              <button type="button" className="community-icon-button" aria-label="Anfrage ablehnen" onClick={() => onRequest('declined')}><X size={18} /></button>
              <button type="button" className="community-secondary" onClick={() => onRequest('accepted')}><Check size={16} /> Annehmen</button>
            </div>
          )}
        </div>
      )}
      <div className="community-match-actions">
        {status === 'joined' && <span className="community-action-status"><Check size={16} /> Du bist dabei</span>}
        {status === 'pending' && <span className="community-action-status"><Clock3 size={16} /> Anfrage gesendet</span>}
        {canJoin && <button type="button" className="community-primary" onClick={onParticipate}>{match.policy === 'approval' ? 'Teilnahme anfragen' : 'Teilnehmen'} <ChevronRight size={16} /></button>}
        {status && <button type="button" className="community-text-button" onClick={onParticipate}>{status === 'joined' ? 'Absagen' : 'Zurückziehen'}</button>}
        {isConfirmed && <button type="button" className="community-secondary" onClick={onCalendar}>{hasReminder ? <Bell size={16} /> : <CalendarPlus size={16} />} {hasReminder ? 'Erinnerung aktiv' : 'Erinnerung & Kalender'}</button>}
        {!status && !canJoin && !isConfirmed && <span className="community-action-status">{start.getTime() <= Date.now() ? 'Termin beendet' : 'Ausgebucht'}</span>}
      </div>
    </article>
  )
}

export function Matches({ sport, onMessage, blocked = [], matchTitle, matchDescription }: CommunityProps & {
  matchTitle?: string
  matchDescription?: string
}) {
  const [state, setState] = useState(() => readLocal(MATCH_KEY, initialMatches()))
  const [mode, setMode] = useState<'discover' | 'own'>('discover')
  const [filtersOpen, setFiltersOpen] = useState(sport === 'tennis')
  const [distance, setDistance] = useState('')
  const [level, setLevel] = useState('')
  const [time, setTime] = useState('')
  const [format, setFormat] = useState('')
  const [composer, setComposer] = useState(false)
  const [calendar, setCalendar] = useState<Match>()

  useEffect(() => {
    const refresh = (event: Event) => {
      if (event instanceof StorageEvent && event.key !== MATCH_KEY) return
      const detail = (event as CustomEvent<MatchState>).detail
      setState(detail ?? readLocal(MATCH_KEY, initialMatches()))
    }
    window.addEventListener(MATCH_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(MATCH_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  function update(change: (current: MatchState) => MatchState) {
    const next = change(readLocal(MATCH_KEY, state))
    setState(next)
    writeLocal(MATCH_KEY, next)
    window.dispatchEvent(new CustomEvent<MatchState>(MATCH_EVENT, { detail: next }))
  }

  const config = sportConfig(sport)
  const now = new Date()
  const enabledFilters = [distance, level, time, format].filter(Boolean).length
  const visible = state.matches.filter(match => {
    if (match.sport !== sport || blocked.includes(match.host)) return false
    if (mode === 'own') return !!match.own || !!state.participation[match.id]
    if (match.own) return false
    if (distance && (match.distance === null || match.distance > Number(distance))) return false
    if (level && match.level !== 'Alle Level' && match.level !== level) return false
    if (format && match.format !== format) return false
    const start = new Date(match.start)
    if (time === 'today') return dateKey(start) === dateKey(now)
    if (time === 'week') return start.getTime() > now.getTime() && start.getTime() < now.getTime() + 7 * 86_400_000
    if (time === 'evening') return Number(berlinHour.format(start)) >= 17
    return true
  }).sort((first, second) => first.start.localeCompare(second.start))

  function participate(match: Match) {
    update(current => {
      const next = { ...current.participation }
      if (next[match.id]) delete next[match.id]
      else next[match.id] = match.policy === 'approval' ? 'pending' : 'joined'
      return {
        ...current,
        participation: next,
        reminders: next[match.id] === 'joined' ? current.reminders : current.reminders.filter(id => id !== match.id),
      }
    })
  }

  const title = matchTitle ?? (sport === 'tennis' ? 'Matches' : sport === 'bjj' ? 'Open Mats' : 'Termine')
  const description = matchDescription ?? (sport === 'tennis' ? 'Einzel oder Doppel, mit einem Partner auf deinem Niveau.' : sport === 'bjj' ? 'Finde deine nächste Runde auf der Matte.' : `Verabrede dich für ${describeSport(sport).label}.`)

  return (
    <section className="community community-matches" aria-labelledby={'community-matches-' + sport}>
      <div className="community-section-heading community-match-page-heading">
        <div><h2 id={'community-matches-' + sport}>{title}</h2><p>{description}</p></div>
        <button type="button" className="community-primary" onClick={() => setComposer(true)}><Plus size={18} /> Erstellen</button>
      </div>
      <div className="community-match-controls">
        <div className="community-segments" aria-label="Termine anzeigen">
          <button type="button" aria-pressed={mode === 'discover'} onClick={() => setMode('discover')}>Entdecken</button>
          <button type="button" aria-pressed={mode === 'own'} onClick={() => setMode('own')}>Meine Termine</button>
        </div>
        {mode === 'discover' && <button type="button" className="community-secondary" aria-expanded={filtersOpen} aria-controls="community-match-filters" onClick={() => setFiltersOpen(open => !open)}><ListFilter size={16} />Filter{enabledFilters ? ' (' + enabledFilters + ')' : ''}</button>}
      </div>
      {mode === 'discover' && filtersOpen && (
        <div className="community-filters" id="community-match-filters">
          <label className="community-field">Entfernung<select value={distance} onChange={event => setDistance(event.target.value)}><option value="">Überall</option><option value="5">Bis 5 km</option><option value="10">Bis 10 km</option><option value="25">Bis 25 km</option></select></label>
          <label className="community-field">{sport === 'tennis' ? 'Spielniveau oder LK' : sport === 'bjj' ? 'Gürtel oder Niveau' : 'Niveau'}<select value={level} onChange={event => setLevel(event.target.value)}><option value="">Alle Level</option>{config.levels.slice(1).map(name => <option key={name}>{name}</option>)}</select></label>
          <label className="community-field">Zeit<select value={time} onChange={event => setTime(event.target.value)}><option value="">Jederzeit</option><option value="today">Heute</option><option value="week">Nächste 7 Tage</option><option value="evening">Abends</option></select></label>
          <label className="community-field">Format<select value={format} onChange={event => setFormat(event.target.value)}><option value="">Alle Formate</option>{config.formats.map(name => <option key={name}>{name}</option>)}</select></label>
        </div>
      )}
      <div className="community-match-grid">
        {visible.map(match => (
          <MatchCard
            key={match.id} match={match} status={state.participation[match.id]} hasReminder={state.reminders.includes(match.id)}
            onParticipate={() => participate(match)} onCalendar={() => setCalendar(match)}
            onRequest={request => update(current => ({ ...current, matches: current.matches.map(entry => entry.id === match.id ? { ...entry, request } : entry) }))}
            onMessage={onMessage}
          />
        ))}
        {visible.length === 0 && <p className="community-empty">{mode === 'own' ? 'Deine Termine und Anfragen erscheinen hier.' : 'Zu diesen Filtern passt gerade kein Termin.'}</p>}
      </div>
      {composer && <MatchComposer sport={sport} onClose={() => setComposer(false)} onCreate={match => {
        update(current => ({ ...current, matches: [...current.matches, match] }))
        setComposer(false)
        setMode('own')
      }} />}
      {calendar && (
        <Sheet title="Erinnerung & Kalender" onClose={() => setCalendar(undefined)}>
          <div className="community-calendar">
            <p>{calendar.title} · {berlinDay.format(new Date(calendar.start))}, {berlinTime.format(new Date(calendar.start))} Uhr</p>
            <label className="community-toggle">
              <span><strong>Sporty-Erinnerung</strong><small>30 Min. vorher, während Sporty geöffnet ist.</small></span>
              <input type="checkbox" checked={state.reminders.includes(calendar.id)} onChange={() => update(current => ({
                ...current, reminders: toggleItem(current.reminders, calendar.id), notified: current.notified.filter(id => id !== calendar.id),
              }))} />
            </label>
            <button type="button" className="community-secondary" onClick={() => downloadCalendar(calendar)}><CalendarPlus size={17} /> Apple Kalender (.ics)</button>
            <a className="community-secondary" href={googleCalendar(calendar)} target="_blank" rel="noreferrer"><CalendarPlus size={17} /> Google Kalender <ArrowUpRight size={15} /></a>
          </div>
        </Sheet>
      )}
    </section>
  )
}

export function SportReminders() {
  const [reminder, setReminder] = useState<Match>()

  useEffect(() => {
    function check() {
      const state = readLocal<MatchState | null>(MATCH_KEY, null)
      if (!state) return
      const now = Date.now()
      const upcoming = state.matches.find(match => (
        state.reminders.includes(match.id) && !state.notified.includes(match.id) &&
        new Date(match.start).getTime() > now && new Date(match.start).getTime() <= now + 30 * 60_000
      ))
      if (!upcoming) return
      setReminder(upcoming)
      writeLocal(MATCH_KEY, { ...state, notified: [...state.notified, upcoming.id] })
    }
    let eventCheck: number | undefined
    const scheduleCheck = () => { eventCheck = window.setTimeout(check, 0) }
    check()
    const timer = window.setInterval(check, 30_000)
    window.addEventListener('storage', scheduleCheck)
    window.addEventListener(MATCH_EVENT, scheduleCheck)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(eventCheck)
      window.removeEventListener('storage', scheduleCheck)
      window.removeEventListener(MATCH_EVENT, scheduleCheck)
    }
  }, [])

  if (!reminder) return null
  return (
    <aside className="community-toast community-reminder" role="status">
      <Bell size={19} /><div><strong>{reminder.title}</strong><span>Um {berlinTime.format(new Date(reminder.start))} Uhr · {reminder.location}</span></div>
      <button type="button" className="community-icon-button" aria-label="Erinnerung schließen" onClick={() => setReminder(undefined)}><X size={18} /></button>
    </aside>
  )
}
