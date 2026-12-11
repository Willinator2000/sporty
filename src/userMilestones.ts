import type { SharedPost } from './communityApi'
import type { Sport } from './sports'
import type { TrophyFinish } from './trophyScene'
import type { Dashboard } from '../pilot/src/data'

export const MILESTONE_STORAGE_KEY = 'sporty.milestones.v1'

export type MilestoneCategory = 'medal' | 'trophy' | 'certificate'

export interface UserActivitySnapshot {
  sports: readonly Sport[]
  levels: Partial<Record<Sport, string>>
  city: string
  hostedRoundsCount: number
  activeRequestsCount: number
  totalRoundsCount: number
  publishedPostsCount: number
  savedPostsCount: number
  completedTrainingCount: number
  bookingsCount: number
}

export interface PersistedMilestoneRecord {
  id: string
  earnedAt: string
}

export interface MilestoneStore {
  schemaVersion: 1
  scopes: Record<string, Record<string, PersistedMilestoneRecord>>
}

export interface MilestoneDefinition {
  id: string
  category: MilestoneCategory
  shape: 'gamification-medal' | 'host-trophy' | 'certificate'
  finish: TrophyFinish
  title: string
  resolveTitle?: (activity: UserActivitySnapshot) => string
  subtitle: string
  unlockAction: string
  unitLabel: string
  target: number
  progress: (activity: UserActivitySnapshot) => number
  isUnlocked?: (activity: UserActivitySnapshot) => boolean
}

export interface EvaluatedMilestone {
  id: string
  category: MilestoneCategory
  shape: 'gamification-medal' | 'host-trophy' | 'certificate'
  finish: TrophyFinish
  title: string
  subtitle: string
  unlockAction: string
  unitLabel: string
  current: number
  target: number
  unlocked: boolean
  earnedAt?: string
  sportLabel: string
  recipientName: string
}

export interface ReadUserActivityInput {
  shared?: boolean
  sports?: readonly Sport[]
  levels?: Partial<Record<Sport, string>>
  city?: string
  dashboard?: Pick<Dashboard, 'groups' | 'requests'> | null
  sharedPosts?: readonly Pick<SharedPost, 'id'>[] | null
  storage?: Pick<Storage, 'getItem'> | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

function readStorageJson<T>(storage: Pick<Storage, 'getItem'> | null, key: string, fallback: T): T {
  if (!storage) return fallback
  try {
    const raw = storage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function countSetLevels(levels: Partial<Record<Sport, string>>): number {
  let count = 0
  for (const value of Object.values(levels)) {
    if (typeof value === 'string' && value.trim().length > 0) count += 1
  }
  return count
}

function uniqueStrings(items: unknown): string[] {
  if (!Array.isArray(items)) return []
  const seen = new Set<string>()
  for (const item of items) {
    if (typeof item === 'string') {
      const trimmed = item.trim()
      if (trimmed) seen.add(trimmed)
    }
  }
  return [...seen]
}

export function resolveMilestoneScope(options: { accountId?: string; shared?: boolean } = {}): string {
  if (options.accountId) return 'account:' + options.accountId
  return options.shared ? 'shared-guest' : 'local'
}

export function readUserActivitySnapshot(input: ReadUserActivityInput = {}): UserActivitySnapshot {
  const storage = input.storage === undefined ? defaultStorage() : input.storage
  const shared = Boolean(input.shared)
  const appState = readStorageJson<Record<string, unknown> | null>(storage, 'sporty.app.v1', null)

  const sports = uniqueStrings(input.sports ?? appState?.sports)
  const rawLevels = input.levels ?? (isRecord(appState?.levels) ? appState.levels : {})
  const levels: Partial<Record<Sport, string>> = {}
  for (const [key, value] of Object.entries(rawLevels)) {
    if (typeof value === 'string' && value.trim().length > 0) {
      levels[key] = value.trim()
    }
  }

  const rawCity = input.city ?? (typeof appState?.city === 'string' ? appState.city : 'Berlin')
  const city = rawCity.trim() || 'Berlin'

  const hostedIds = new Set<string>()
  const activeRequestIds = new Set<string>()

  if (input.dashboard) {
    for (const group of input.dashboard.groups ?? []) {
      if (group && typeof group.id === 'string' && group.id) {
        hostedIds.add('group:' + group.id)
      }
    }
    for (const req of input.dashboard.requests ?? []) {
      if (
        req &&
        (req.status === 'accepted' || req.status === 'pending') &&
        typeof req.roundId === 'string' &&
        req.roundId
      ) {
        activeRequestIds.add('round:' + req.roundId)
      }
    }
  }

  if (!shared) {
    const matchState = readStorageJson<Record<string, unknown> | null>(storage, 'sporty:community-matches-v1', null)
    const matches = Array.isArray(matchState?.matches) ? matchState.matches : []
    for (const match of matches) {
      if (isRecord(match) && match.own === true && typeof match.id === 'string' && match.id) {
        hostedIds.add('local-match:' + match.id)
      }
    }
    const participation = isRecord(matchState?.participation) ? matchState.participation : {}
    for (const [matchId, status] of Object.entries(participation)) {
      if (matchId && (status === 'joined' || status === 'pending')) {
        activeRequestIds.add('local-req:' + matchId)
      }
    }
  }

  const hostedRoundsCount = hostedIds.size
  const activeRequestsCount = activeRequestIds.size
  const totalRoundsCount = hostedRoundsCount + activeRequestsCount

  const publishedPostIds = new Set<string>()
  if (shared) {
    for (const post of input.sharedPosts ?? []) {
      if (post && typeof post.id === 'string' && post.id) {
        publishedPostIds.add(post.id)
      }
    }
  } else {
    const localPosts = readStorageJson<unknown[]>(storage, 'sporty:community-posts-v1', [])
    if (Array.isArray(localPosts)) {
      for (const post of localPosts) {
        if (isRecord(post) && post.own === true && typeof post.id === 'string' && post.id) {
          publishedPostIds.add(post.id)
        }
      }
    }
  }
  const publishedPostsCount = publishedPostIds.size

  const savedKey = shared ? 'sporty:shared-saved-posts-v1' : 'sporty:community-saved-v1'
  const savedPostsCount = uniqueStrings(readStorageJson<unknown[]>(storage, savedKey, [])).length

  const trainingEntries = readStorageJson<unknown[]>(storage, 'sporty.training.v1', [])
  const completedTrainingIds = new Set<string>()
  if (Array.isArray(trainingEntries)) {
    for (const entry of trainingEntries) {
      if (
        isRecord(entry) &&
        entry.sample !== true &&
        entry.status === 'done' &&
        typeof entry.id === 'string' &&
        entry.id
      ) {
        completedTrainingIds.add(entry.id)
      }
    }
  }
  const completedTrainingCount = completedTrainingIds.size

  const rawBookings = readStorageJson<unknown[]>(storage, 'sporty.discover.bookings', [])
  const bookingKeys = new Set<string>()
  if (Array.isArray(rawBookings)) {
    for (const booking of rawBookings) {
      if (!isRecord(booking)) continue
      const key =
        typeof booking.code === 'string' && booking.code
          ? booking.code
          : typeof booking.placeId === 'string' && typeof booking.day === 'string' && typeof booking.time === 'string'
            ? `${booking.placeId}:${booking.day}:${booking.time}`
            : ''
      if (key) bookingKeys.add(key)
    }
  }
  const bookingsCount = bookingKeys.size

  return {
    sports,
    levels,
    city,
    hostedRoundsCount,
    activeRequestsCount,
    totalRoundsCount,
    publishedPostsCount,
    savedPostsCount,
    completedTrainingCount,
    bookingsCount,
  }
}

export const MILESTONE_DEFINITIONS: readonly MilestoneDefinition[] = [
  {
    id: 'milestone:first-round',
    category: 'medal',
    shape: 'gamification-medal',
    finish: 'bronze',
    title: 'Erste Spielrunde',
    subtitle: 'Deine erste Runde über Sporty organisiert oder angefragt.',
    unlockAction: 'Erstelle eine Spielrunde oder frage einen Platz an.',
    unitLabel: 'Runde',
    target: 1,
    progress: (activity) => activity.totalRoundsCount,
  },
  {
    id: 'milestone:regular-5',
    category: 'medal',
    shape: 'gamification-medal',
    finish: 'silver',
    title: 'Stammspieler · 5 Runden',
    subtitle: 'Regelmäßig auf dem Platz, der Matte oder der Laufstrecke.',
    unlockAction: 'Erreiche 5 organisierte oder angefragte Runden.',
    unitLabel: 'Runden',
    target: 5,
    progress: (activity) => activity.totalRoundsCount,
  },
  {
    id: 'milestone:champion-10',
    category: 'medal',
    shape: 'gamification-medal',
    finish: 'chrome-gold',
    title: 'Match-Champion · 10 Runden',
    subtitle: 'Zehn aktive Spielrunden in deiner Sporty-Bilanz.',
    unlockAction: 'Erreiche 10 organisierte oder angefragte Runden.',
    unitLabel: 'Runden',
    target: 10,
    progress: (activity) => activity.totalRoundsCount,
  },
  {
    id: 'milestone:multi-sport-3',
    category: 'medal',
    shape: 'gamification-medal',
    finish: 'platinum',
    title: 'Multi-Sport-Athlet',
    subtitle: 'Vielseitig aktiv in mindestens drei Sportarten.',
    unlockAction: 'Wähle mindestens 3 Sportarten in deinem Profil aus.',
    unitLabel: 'Sportarten',
    target: 3,
    progress: (activity) => activity.sports.length,
  },
  {
    id: 'milestone:training-3',
    category: 'medal',
    shape: 'gamification-medal',
    finish: 'bronze',
    title: 'Trainings-Serie · Bronze',
    subtitle: 'Drei abgeschlossene Einheiten im eigenen Trainingsplan.',
    unlockAction: 'Schließe 3 eigene Trainingseinheiten im Logbuch ab.',
    unitLabel: 'Einheiten',
    target: 3,
    progress: (activity) => activity.completedTrainingCount,
  },
  {
    id: 'milestone:training-10',
    category: 'medal',
    shape: 'gamification-medal',
    finish: 'silver',
    title: 'Trainings-Serie · Silber',
    subtitle: 'Zehn abgeschlossene Einheiten zeigen echte Kontinuität.',
    unlockAction: 'Schließe 10 eigene Trainingseinheiten im Logbuch ab.',
    unitLabel: 'Einheiten',
    target: 10,
    progress: (activity) => activity.completedTrainingCount,
  },
  {
    id: 'milestone:host-cup',
    category: 'trophy',
    shape: 'host-trophy',
    finish: 'chrome-gold',
    title: 'Gastgeber-Pokal',
    subtitle: 'Für deine erste selbst organisierte Spielrunde auf Sporty.',
    unlockAction: 'Organisiere mindestens 1 eigene Spielrunde.',
    unitLabel: 'eigene Runde',
    target: 1,
    progress: (activity) => activity.hostedRoundsCount,
  },
  {
    id: 'milestone:community-voice',
    category: 'trophy',
    shape: 'host-trophy',
    finish: 'silver',
    title: 'Community-Stimme',
    subtitle: 'Dein erster veröffentlichter Beitrag im Sporty-Feed.',
    unlockAction: 'Veröffentliche mindestens 1 Beitrag im Feed.',
    unitLabel: 'Beitrag',
    target: 1,
    progress: (activity) => activity.publishedPostsCount,
  },
  {
    id: 'milestone:cert-activity',
    category: 'certificate',
    shape: 'certificate',
    finish: 'chrome-gold',
    title: 'Sporty Aktivitäts-Zertifikat',
    subtitle: 'Urkunde für hinterlegtes Niveau und erste Sporty-Aktivität.',
    unlockAction: 'Setze ein Spielniveau und erfasse eine Runde, Einheit oder einen Beitrag.',
    unitLabel: 'Aktivität mit Niveau',
    target: 1,
    progress: (activity) => {
      const hasLevel = countSetLevels(activity.levels) >= 1
      const activityCount = activity.totalRoundsCount + activity.completedTrainingCount + activity.publishedPostsCount
      return hasLevel && activityCount >= 1 ? 1 : 0
    },
    isUnlocked: (activity) =>
      countSetLevels(activity.levels) >= 1 &&
      activity.totalRoundsCount + activity.completedTrainingCount + activity.publishedPostsCount >= 1,
  },
  {
    id: 'milestone:cert-explorer',
    category: 'certificate',
    shape: 'certificate',
    finish: 'platinum',
    title: 'Berlin-Entdecker-Zertifikat',
    resolveTitle: (activity) =>
      activity.city && activity.city !== 'Berlin'
        ? `${activity.city}-Entdecker-Zertifikat`
        : 'Berlin-Entdecker-Zertifikat',
    subtitle: 'Auszeichnung für vielseitige Sporty-Entdecker in mehreren Bereichen.',
    unlockAction: 'Wähle mindestens 2 Sportarten und sammle 2 Aktivitäten (Runden, Training, Beiträge, Buchungen).',
    unitLabel: 'Aktivitäten',
    target: 2,
    progress: (activity) => {
      const raw =
        activity.totalRoundsCount +
        activity.completedTrainingCount +
        activity.publishedPostsCount +
        activity.bookingsCount +
        activity.savedPostsCount
      return activity.sports.length >= 2 ? Math.min(2, raw) : Math.min(1, raw)
    },
    isUnlocked: (activity) =>
      activity.sports.length >= 2 &&
      activity.totalRoundsCount +
        activity.completedTrainingCount +
        activity.publishedPostsCount +
        activity.bookingsCount +
        activity.savedPostsCount >=
        2,
  },
  {
    id: 'milestone:cert-rounds',
    category: 'certificate',
    shape: 'certificate',
    finish: 'gold',
    title: 'Spielrunden-Zertifikat',
    subtitle: 'Bestätigung über mindestens drei gemeinsame Sporty-Spielrunden.',
    unlockAction: 'Organisiere oder spiele insgesamt 3 Spielrunden.',
    unitLabel: 'Runden',
    target: 3,
    progress: (activity) => activity.totalRoundsCount,
  },
]

function sanitizeRecords(raw: unknown): Record<string, PersistedMilestoneRecord> {
  if (!isRecord(raw)) return {}
  const clean: Record<string, PersistedMilestoneRecord> = {}
  for (const [id, entry] of Object.entries(raw)) {
    if (
      isRecord(entry) &&
      typeof entry.id === 'string' &&
      entry.id === id &&
      typeof entry.earnedAt === 'string' &&
      entry.earnedAt.trim().length > 0
    ) {
      clean[id] = { id: entry.id, earnedAt: entry.earnedAt }
    }
  }
  return clean
}

function readStore(storage: Pick<Storage, 'getItem'> | null): MilestoneStore {
  const parsed = readStorageJson<unknown>(storage, MILESTONE_STORAGE_KEY, null)
  if (!isRecord(parsed) || parsed.schemaVersion !== 1 || !isRecord(parsed.scopes)) {
    return { schemaVersion: 1, scopes: {} }
  }
  const scopes: Record<string, Record<string, PersistedMilestoneRecord>> = {}
  for (const [scope, records] of Object.entries(parsed.scopes)) {
    scopes[scope] = sanitizeRecords(records)
  }
  return { schemaVersion: 1, scopes }
}

export function loadMilestoneRecords(
  scope: string,
  storage: Pick<Storage, 'getItem'> | null = defaultStorage(),
): Record<string, PersistedMilestoneRecord> {
  const store = readStore(storage)
  const existing = store.scopes[scope]
  return existing ? { ...existing } : {}
}

export function saveMilestoneRecords(
  scope: string,
  records: Record<string, PersistedMilestoneRecord>,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = defaultStorage(),
): MilestoneStore {
  const current = readStore(storage)
  const nextStore: MilestoneStore = {
    schemaVersion: 1,
    scopes: {
      ...current.scopes,
      [scope]: sanitizeRecords(records),
    },
  }
  if (storage) {
    try {
      storage.setItem(MILESTONE_STORAGE_KEY, JSON.stringify(nextStore))
    } catch {
      /* In-memory evaluation continues cleanly when storage writes are blocked. */
    }
  }
  return nextStore
}

export function evaluateUserMilestones(
  activity: UserActivitySnapshot,
  existingRecords: Record<string, PersistedMilestoneRecord>,
  options?: { nowIso?: string; recipientName?: string; sportLabel?: string },
): {
  milestones: EvaluatedMilestone[]
  records: Record<string, PersistedMilestoneRecord>
  newlyUnlockedIds: string[]
} {
  const nowIso = options?.nowIso ?? new Date().toISOString()
  const recipientName = options?.recipientName?.trim() || 'Sporty-Mitglied'
  const sportLabel = options?.sportLabel?.trim() || 'Alle Sportarten'
  const records: Record<string, PersistedMilestoneRecord> = sanitizeRecords(existingRecords)
  const newlyUnlockedIds: string[] = []

  const milestones: EvaluatedMilestone[] = MILESTONE_DEFINITIONS.map((definition) => {
    const raw = definition.progress(activity)
    const rawCurrent = Number.isFinite(raw) ? Math.max(0, raw) : 0
    const conditionMet = definition.isUnlocked
      ? definition.isUnlocked(activity)
      : rawCurrent >= definition.target

    const existing = records[definition.id]
    let unlocked = Boolean(existing)
    let earnedAt = existing?.earnedAt

    if (!existing && conditionMet) {
      unlocked = true
      earnedAt = nowIso
      records[definition.id] = { id: definition.id, earnedAt: nowIso }
      newlyUnlockedIds.push(definition.id)
    }

    const title = definition.resolveTitle ? definition.resolveTitle(activity) : definition.title
    const current = unlocked
      ? Math.max(rawCurrent, definition.target)
      : Math.min(rawCurrent, Math.max(0, definition.target - 1))

    return {
      id: definition.id,
      category: definition.category,
      shape: definition.shape,
      finish: definition.finish,
      title,
      subtitle: definition.subtitle,
      unlockAction: definition.unlockAction,
      unitLabel: definition.unitLabel,
      current,
      target: definition.target,
      unlocked,
      ...(earnedAt ? { earnedAt } : {}),
      sportLabel,
      recipientName,
    }
  })

  return { milestones, records, newlyUnlockedIds }
}

export function syncUserMilestones(
  scope: string,
  activity: UserActivitySnapshot,
  options?: {
    nowIso?: string
    recipientName?: string
    sportLabel?: string
    storage?: Pick<Storage, 'getItem' | 'setItem'> | null
  },
): {
  milestones: EvaluatedMilestone[]
  records: Record<string, PersistedMilestoneRecord>
  newlyUnlockedIds: string[]
} {
  const storage = options?.storage === undefined ? defaultStorage() : options.storage
  const existing = loadMilestoneRecords(scope, storage)
  const result = evaluateUserMilestones(activity, existing, options)
  if (result.newlyUnlockedIds.length > 0) {
    saveMilestoneRecords(scope, result.records, storage)
  }
  return result
}
