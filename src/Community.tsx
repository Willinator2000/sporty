import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  ArrowUpRight, Bell, Bookmark, CalendarDays, CalendarPlus, Check, ChevronRight, CircleHelp,
  Clock3, FileText, Globe2, Heart, ImagePlus, ListFilter, MapPin, MessageCircle, Plus, Send,
  ShoppingBag, Trophy, UserRoundPlus, Users, Video, X,
} from 'lucide-react'
import { describeSport, isFeaturedSport, type FeaturedSport, type Sport } from './sports'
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

function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const node = dialog.current
    if (node && !node.open) node.showModal()
    return () => node?.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="community-sheet"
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
  const initials = name.split(' ').slice(0, 2).map(part => part[0]).join('')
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

function PostComposer({ sport, sports, onPost, onClose }: { sport: Sport; sports: Sport[]; onPost: (post: Post) => void; onClose: () => void }) {
  const [postSport, setPostSport] = useState(sport)
  const [kind, setKind] = useState<PostKind>('text')
  const [text, setText] = useState('')
  const [attachment, setAttachment] = useState<File>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const needsAttachment = kind === 'photo' || kind === 'video'

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || (!text.trim() && !attachment) || (needsAttachment && !attachment)) return
    const id = newId()
    setPending(true)
    setError('')
    try {
      if (attachment) await saveAsset(id, attachment)
      onPost({ id, sport: postSport, kind, author: 'Du', location: 'Berlin', age: 'gerade eben', text: text.trim(), likes: 0, own: true, attachmentId: attachment ? id : undefined })
    } catch {
      setError('Das Medium ließ sich auf diesem Gerät nicht speichern. Versuch es mit einer kleineren Datei.')
      setPending(false)
    }
  }

  return (
    <Sheet title="Beitrag erstellen" onClose={onClose}>
      <form className="community-form" onSubmit={publish}>
        {sports.length > 1 && <label className="community-field">
          Sportart
          <select value={postSport} onChange={(event) => setPostSport(event.target.value)}>
            {sports.map((id) => <option key={id} value={id}>{describeSport(id).label}</option>)}
          </select>
        </label>}
        <div className="community-segments" aria-label="Art des Beitrags">
          {COMPOSER.map(({ key, label, icon: Icon }) => (
            <button
              type="button" key={key} aria-pressed={key === kind}
              onClick={() => { setKind(key); setAttachment(undefined); setError('') }}
            ><Icon size={15} />{label}</button>
          ))}
        </div>
        <label className="community-field">
          {kind === 'question' ? 'Deine Frage' : kind === 'invitation' ? 'Wozu lädst du ein?' : 'Dein Beitrag'}
          <textarea value={text} onChange={event => setText(event.target.value)} rows={4} maxLength={500} placeholder="Was möchtest du teilen?" required={!needsAttachment} />
        </label>
        {needsAttachment && (
          <label className="community-field">
            {kind === 'photo' ? 'Foto' : 'Video'} auswählen
            <input key={kind} type="file" accept={kind === 'photo' ? 'image/*' : 'video/*'} onChange={event => {
              const input = event.currentTarget
              const file = input.files?.[0]
              const expectedType = kind === 'photo' ? 'image/' : 'video/'
              if (file && (file.size > 24 * 1024 * 1024 || !file.type.startsWith(expectedType))) {
                setAttachment(undefined)
                setError('Wähle eine passende Datei bis 24 MB.')
                input.value = ''
              } else {
                setAttachment(file)
                setError('')
              }
            }} required />
          </label>
        )}
        {error && <p className="community-form-error" role="alert">{error}</p>}
        <button type="submit" className="community-primary" disabled={pending || (needsAttachment ? !attachment : !text.trim())}>
          <Send size={17} />{pending ? 'Wird gespeichert …' : 'Veröffentlichen'}
        </button>
      </form>
    </Sheet>
  )
}

export function SportFeed({ sport, sports, onNavigate, onMessage, onExplore, onMatch, initialFollowing = [], blocked = [], onFollowingChange, showOverview = true, feedTitle = 'Feed' }: CommunityProps & {
  sports?: Sport[]
  onMatch?: (sport: Sport) => void
  showOverview?: boolean
  feedTitle?: string
}) {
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
        <PostComposer sport={sport} sports={feedSports} onClose={() => setComposer(false)} onPost={post => {
          setPosts(current => [post, ...current])
          setFilter(post.kind === 'video' && filter === 'clips' ? 'clips' : 'all')
          setComposer(false)
          setNotice('Beitrag veröffentlicht.')
        }} />
      )}
    </div>
  )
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
