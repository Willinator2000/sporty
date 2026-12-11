import { useId } from 'react'
import {
  ArrowRight, Bike, Building2, CalendarDays, ChevronRight, CircleDot, Dumbbell, Flag, Footprints, Gamepad2,
  Gauge, Goal, Layers3, MapPin, MessageCircle, Mountain, Route, Sailboat, ShoppingBag, Snowflake,
  Swords, Target, Ticket, Timer, Trophy, UserRound, UsersRound, Waves, type LucideIcon,
} from 'lucide-react'
import type { SportWorldConfig, WorldAction } from './sportWorlds'
import { getSportPresentation } from './sportPersonalization'
import { SportIcon, hasCustomSportIcon } from './SportIcon'
import { venues } from './discoveryData'
import './world.css'

const actionIcons: Record<WorldAction, LucideIcon> = {
  feed: MessageCircle,
  matches: UsersRound,
  training: CalendarDays,
  bookings: MapPin,
  clubs: Building2,
  events: Ticket,
  rankings: Trophy,
  market: ShoppingBag,
  profile: UserRound,
}

const sportIcons: Record<SportWorldConfig['tone'], LucideIcon> = {
  clay: CircleDot,
  mat: Layers3,
  track: Footprints,
  field: Goal,
  court: CircleDot,
  water: Waves,
  ice: Snowflake,
  studio: Dumbbell,
  outdoor: Mountain,
}

const heroPhotos: Record<string, string> = {
  tennis: '/images/tennis-hero.webp',
  bjj: '/images/bjj-hero.webp',
}

const sportMotifs = new Map<string, LucideIcon>([
  ['radfahren', Bike], ['mountainbike', Bike], ['wandern', Route], ['orientierungslauf', Route],
  ['fechten', Swords], ['segeln', Sailboat], ['golf', Flag], ['bogenschiessen', Target],
  ['darts', Target], ['schach', Timer], ['esports', Gamepad2], ['simracing', Gauge],
])

export function SportWorld({ world, city, level, onAction, onLevel, compact = false, onFindOpenMat, onCompose }: {
  world: SportWorldConfig
  city: string
  level?: string
  onAction: (action: WorldAction) => void
  onLevel: () => void
  compact?: boolean
  onFindOpenMat?: () => void
  onCompose?: (mode: 'invitation' | 'question') => void
}) {
  const heading = useId()
  const FallbackToneIcon = sportIcons[world.tone]
  const PrimaryIcon = actionIcons[world.primary.action]
  const SpotlightIcon = actionIcons[world.spotlight.action]
  const photo = heroPhotos[world.id] === world.photo ? world.photo : undefined
  const leadWithSpotlight = world.layout === 'academy' || world.layout === 'studio'

  if (compact) {
    const tennis = world.id === 'tennis'
    const bjj = world.id === 'bjj'
    const pilot = tennis || bjj
    const style = getSportPresentation(world.id)
    const Motif = sportMotifs.get(world.id) ?? (style.theme === 'precision' ? Target : FallbackToneIcon)
    const hasPlaces = venues.some((venue) => venue.city === city && venue.sports.includes(world.id))
    const context = tennis ? 'Sandplätze, Halle und das nächste Doppel' : bjj ? 'Gi, No-Gi und die nächste Open Mat' : style.signature ?? world.eyebrow
    const primaryLabel = tennis ? 'Platz finden' : bjj && onFindOpenMat ? 'Open Mats finden' : style.invite
    const primary = onFindOpenMat ?? (() => pilot || !onCompose ? onAction(world.primary.action) : onCompose('invitation'))
    const secondary = tennis ? { label: 'Ranglisten', action: () => onAction('rankings') }
      : bjj ? { label: 'Alle Gyms', action: () => onAction('clubs') }
      : hasPlaces ? { label: style.place, action: () => onAction('bookings') }
      : style.theme === 'fitness' ? { label: 'Einheiten', action: () => onAction('training') }
      : { label: 'Frage stellen', action: () => onCompose ? onCompose('question') : onAction('feed') }
    return <section className="compact-sport" data-tone={world.tone} data-layout={world.layout} data-pilot={pilot || undefined} aria-labelledby={heading}>
      <div className="compact-sport-identity" data-photo={Boolean(photo)} data-motif={!pilot || undefined}>
        <div className="compact-sport-title">
          <p className="compact-sport-location">{style.online ? 'Online' : <><MapPin size={13} aria-hidden="true" /> {city}</>}</p>
          <h1 id={heading}>{world.title}</h1>
          <p className="compact-sport-context">{context}</p>
        </div>
        {photo && <img className="compact-sport-photo" src={photo} alt="" decoding="async" />}
        {!pilot && <span className="compact-sport-motif" aria-hidden="true">
          {hasCustomSportIcon(world.id) ? <SportIcon sport={world.id} size={32} strokeWidth={1.65} /> : <Motif size={28} strokeWidth={1.4} />}
        </span>}
      </div>
      <div className="compact-sport-actions">
        <button type="button" className="compact-sport-primary" onClick={primary}>
          <span>{primaryLabel}</span><ArrowRight size={16} aria-hidden="true" />
        </button>
        <button type="button" className="compact-sport-secondary" onClick={secondary.action}>{secondary.label}</button>
        <button type="button" className="compact-sport-level" onClick={onLevel} aria-label={level ? `${level} bearbeiten` : pilot ? world.levelLabel : `${style.level} ergänzen`}>
          {level ?? style.level}
        </button>
      </div>
    </section>
  }

  const spotlight = (
    <button className="sport-world-spotlight" type="button" onClick={() => onAction(world.spotlight.action)}>
      <span className="sport-world-spotlight-icon"><SpotlightIcon size={19} aria-hidden="true" /></span>
      <span className="sport-world-spotlight-copy">
        <small>{world.spotlight.label}</small>
        <strong>{world.spotlight.title}</strong>
        <span>{world.spotlight.detail}</span>
      </span>
      <ArrowRight className="sport-world-arrow" size={17} aria-hidden="true" />
    </button>
  )

  const routes = world.links.length > 0 && (
    <ul className="sport-world-routes">
      {world.links.map(link => {
        const Icon = actionIcons[link.action]
        return (
          <li key={`${link.action}-${link.label}`}>
            <button className="sport-world-route" type="button" onClick={() => onAction(link.action)}>
              <span className="sport-world-route-icon"><Icon size={18} aria-hidden="true" /></span>
              <span className="sport-world-route-copy">
                <strong>{link.label}</strong>
                <small>{link.detail}</small>
              </span>
              <ChevronRight className="sport-world-route-arrow" size={15} aria-hidden="true" />
            </button>
          </li>
        )
      })}
    </ul>
  )

  return (
    <section className={`sport-world sport-world--${world.layout}`} aria-labelledby={heading}>
      <header className="sport-world-hero" data-has-photo={photo ? true : undefined}>
        {photo ? (
          <img className="sport-world-photo" src={photo} alt="" decoding="async" />
        ) : (
          <div className={`sport-world-diagram sport-world-diagram--${world.tone}`} aria-hidden="true">
            <span />
          </div>
        )}
        <div className="sport-world-intro">
          <p className="sport-world-eyebrow">
            {hasCustomSportIcon(world.id) ? <SportIcon sport={world.id} size={17} /> : <FallbackToneIcon size={16} aria-hidden="true" />} {world.eyebrow}
          </p>
          <h1 id={heading}>{world.title}</h1>
          <p className="sport-world-tagline">{world.tagline}</p>
        </div>
      </header>

      <div className="sport-world-context">
        <span className="sport-world-city"><MapPin size={15} aria-hidden="true" /> {city}</span>
        <button
          className="sport-world-level"
          type="button"
          aria-label={level ? `${world.levelLabel}: ${level} bearbeiten` : world.levelLabel}
          onClick={onLevel}
        >
          <Gauge size={15} aria-hidden="true" />
          <span>{level || world.levelLabel}</span>
          <ChevronRight size={13} aria-hidden="true" />
        </button>
      </div>

      <button className="sport-world-primary" type="button" onClick={() => onAction(world.primary.action)}>
        <span className="sport-world-primary-icon"><PrimaryIcon size={21} aria-hidden="true" /></span>
        <span className="sport-world-primary-copy">
          <strong>{world.primary.label}</strong>
          <small>{world.primary.detail}</small>
        </span>
        <ArrowRight className="sport-world-arrow" size={20} aria-hidden="true" />
      </button>

      {leadWithSpotlight ? <>{spotlight}{routes}</> : <>{routes}{spotlight}</>}
    </section>
  )
}
