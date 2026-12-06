import { useId } from 'react'
import {
  ArrowRight, Building2, CalendarDays, ChevronRight, CircleDot, Dumbbell, Footprints, Gauge, Goal,
  Layers3, MapPin, MessageCircle, Mountain, ShoppingBag, Snowflake, Ticket, Trophy,
  UserRound, UsersRound, Waves, type LucideIcon,
} from 'lucide-react'
import type { SportWorldConfig, WorldAction } from './sportWorlds'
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

export function SportWorld({ world, city, level, onAction, onLevel, compact = false, onFindOpenMat }: {
  world: SportWorldConfig
  city: string
  level?: string
  onAction: (action: WorldAction) => void
  onLevel: () => void
  compact?: boolean
  onFindOpenMat?: () => void
}) {
  const heading = useId()
  const SportIcon = sportIcons[world.tone]
  const PrimaryIcon = actionIcons[world.primary.action]
  const SpotlightIcon = actionIcons[world.spotlight.action]
  const photo = heroPhotos[world.id] === world.photo ? world.photo : undefined
  const leadWithSpotlight = world.layout === 'academy' || world.layout === 'studio'

  if (compact) {
    const tennis = world.id === 'tennis'
    const bjj = world.id === 'bjj'
    const secondaryAction = tennis ? 'rankings' : bjj ? 'clubs' : 'training'
    const secondary = world.links.find((link) => link.action === secondaryAction)
    const context = tennis ? 'Sand & Halle' : bjj ? 'Gi und No-Gi' : world.eyebrow
    const primaryLabel = tennis ? 'Platz finden' : bjj && onFindOpenMat ? 'Open Mats finden' : world.primary.label
    return <section className="compact-sport" data-tone={world.tone} data-layout={world.layout} aria-labelledby={heading}>
      <div className="compact-sport-identity" data-photo={Boolean(photo)}>
        <div className="compact-sport-title">
          <p className="compact-sport-location"><MapPin size={13} aria-hidden="true" /> {city}</p>
          <h1 id={heading}>{world.title}</h1>
          <p className="compact-sport-context">{context}</p>
        </div>
        {photo && <img className="compact-sport-photo" src={photo} alt="" decoding="async" />}
      </div>
      <div className="compact-sport-actions">
        <button type="button" className="compact-sport-primary" onClick={onFindOpenMat ?? (() => onAction(world.primary.action))}>
          {primaryLabel}<ArrowRight size={16} aria-hidden="true" />
        </button>
        {secondary && <button type="button" onClick={() => onAction(secondary.action)}>{tennis ? 'Ranglisten' : bjj ? 'Alle Gyms' : secondary.label}</button>}
        <button type="button" className="compact-sport-level" onClick={onLevel} aria-label={level ? `${level} bearbeiten` : world.levelLabel}>
          {level ?? (bjj ? 'Gürtel' : tennis ? 'LK' : 'Niveau')}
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
          <p className="sport-world-eyebrow"><SportIcon size={16} aria-hidden="true" /> {world.eyebrow}</p>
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
