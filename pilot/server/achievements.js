import { currentAccount } from './accounts.js'
import { ApiError, body, json, line } from './http.js'
import { officialTrophies } from '../../src/officialTrophies.ts'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const featuredSources = new Map([
  ['atp-finals-2025', ['atptour.com']],
  ['tennis-ranking', ['atptour.com', 'wtatennis.com', 'itftennis.com']],
  ['first-match', []],
  ['club-win', []],
  ['ibjjf-pans-gi-2026', ['ibjjf.com', 'ibjjfdb.com']],
  ['bjj-podium', []],
  ['first-openmat', []],
  ['bjj-ranking', ['ibjjf.com', 'ibjjfdb.com']],
  ...officialTrophies.map(trophy => [trophy.id, [trophy.host]]),
])
const genericBadge = /^(.*):(first-event|result|ranking)$/
const sportSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function badgeId(value) {
  const id = line(value, 'Die Trophäe', 2, 80)
  if (featuredSources.has(id)) return id
  const sport = genericBadge.exec(id)?.[1]
  if (!sport || sport === 'tennis' || sport === 'bjj') throw new ApiError(400, 'Diese Trophäe ist nicht verfügbar.')
  if (sportSlug.test(sport) && sport.length <= 60) return id
  if (sport.startsWith('custom:') && line(sport.slice(7), 'Der Sportname', 2, 60)) return id
  throw new ApiError(400, 'Diese Trophäe ist nicht verfügbar.')
}

function evidence(value, id) {
  const raw = line(value, 'Der Beleg', 8, 1600)
  let url
  try { url = new URL(raw) } catch { throw new ApiError(400, 'Gib eine vollständige HTTPS-Adresse als Beleg an.') }
  if (url.protocol !== 'https:' || !raw.startsWith('https://') || url.username || url.password || url.port || !url.hostname.includes('.')) {
    throw new ApiError(400, 'Gib eine HTTPS-Adresse ohne Zugangsdaten als Beleg an.')
  }
  const hosts = featuredSources.get(id)
  if (hosts?.length && !hosts.some((host) => url.hostname === host || url.hostname.endsWith('.' + host))) {
    throw new ApiError(400, 'Verlinke das Ergebnis auf der offiziellen Seite des Verbands.')
  }
  return url.href
}

function canReview(account, moderatorIds) {
  return account?.provider === 'google'
    && typeof moderatorIds === 'string'
    && moderatorIds.split(',').some((value) => value.trim() === account.id)
}

function forClient(row) {
  return {
    id: row.id,
    badgeId: row.badge_id,
    source: row.source,
    status: row.status,
    createdAt: row.created_at,
    ...(row.display_name ? { displayName: row.display_name } : {}),
  }
}

const columns = 'id, badge_id, source, status, created_at'

export async function visibleTrophyIds(db, accountId) {
  if (!accountId) return []
  const { results } = await db.prepare(`SELECT claim.badge_id
    FROM sporty_trophy_showcase showcase JOIN json_each(showcase.badges) selection
    JOIN sporty_achievement_claims claim ON claim.account_id = showcase.account_id AND claim.badge_id = selection.value
    WHERE showcase.account_id = ? AND claim.status = 'approved'
    ORDER BY selection.key`).bind(accountId).all()
  return results.map(row => row.badge_id)
}

async function overview(db, account, reviewer) {
  if (!account) return { claims: [], reviewer: false }
  const { results } = await db.prepare(`SELECT ${columns} FROM sporty_achievement_claims
    WHERE account_id = ? ORDER BY created_at DESC, id DESC`).bind(account.id).all()
  const claims = results.map(forClient)
  const showcase = await visibleTrophyIds(db, account.id)
  if (!reviewer) return { claims, reviewer, showcase }
  const pending = await db.prepare(`SELECT c.id, c.badge_id, c.source, c.status, c.created_at, p.name AS display_name
    FROM sporty_achievement_claims c LEFT JOIN community_profiles p ON p.account_id = c.account_id
    WHERE c.status = 'pending' AND c.account_id <> ?
    ORDER BY c.created_at, c.id LIMIT 100`).bind(account.id).all()
  return { claims, reviewer, showcase, submissions: pending.results.map(forClient) }
}

async function saveShowcase(db, accountId, badges) {
  if (!Array.isArray(badges) || badges.length > 3) {
    throw new ApiError(400, 'Wähle bis zu drei verschiedene Trophäen.')
  }
  const ids = badges.map(badgeId)
  if (new Set(ids).size !== ids.length) throw new ApiError(400, 'Wähle jede Trophäe nur einmal.')
  const row = await db.prepare(`INSERT INTO sporty_trophy_showcase (account_id, badges)
    SELECT ?, ? WHERE NOT EXISTS (
      SELECT 1 FROM json_each(?) selected WHERE NOT EXISTS (
        SELECT 1 FROM sporty_achievement_claims claim
        WHERE claim.account_id = ? AND claim.badge_id = selected.value AND claim.status = 'approved'
      )
    ) ON CONFLICT (account_id) DO UPDATE SET badges = excluded.badges
    RETURNING account_id`).bind(accountId, JSON.stringify(ids), JSON.stringify(ids), accountId).first()
  if (!row) throw new ApiError(400, 'Du kannst nur deine bestätigten Trophäen ausstellen.')
  return { showcase: ids }
}

async function submitClaim(db, accountId, fields, now) {
  const id = badgeId(fields.badgeId)
  const source = evidence(fields.source, id)
  const claimId = crypto.randomUUID()
  const row = await db.prepare(`INSERT INTO sporty_achievement_claims (id, account_id, badge_id, source, created_at)
    SELECT ?, ?, ?, ?, ?
    WHERE (SELECT count(*) FROM sporty_achievement_claims WHERE account_id = ?) < 100
      OR EXISTS (SELECT 1 FROM sporty_achievement_claims WHERE account_id = ? AND badge_id = ?)
    ON CONFLICT (account_id, badge_id) DO UPDATE SET id = excluded.id, source = excluded.source,
      created_at = excluded.created_at, status = 'pending', reviewed_at = NULL, reviewed_by = NULL
    WHERE sporty_achievement_claims.status = 'rejected'
    RETURNING ${columns}`).bind(claimId, accountId, id, source, now, accountId, accountId, id).first()
  if (row) return { claim: forClient(row) }
  const existing = await db.prepare(`SELECT ${columns} FROM sporty_achievement_claims
    WHERE account_id = ? AND badge_id = ?`).bind(accountId, id).first()
  if (existing?.source === source) return { claim: forClient(existing) }
  if (!existing) throw new ApiError(429, 'Für dein Konto sind bereits 100 Trophäen-Anträge gespeichert.')
  throw new ApiError(409, 'Für diese Trophäe liegt bereits ein Beleg vor.')
}

async function reviewClaim(db, accountId, id, decision, now) {
  if (decision !== 'approved' && decision !== 'rejected') throw new ApiError(400, 'Wähle eine gültige Entscheidung.')
  const row = await db.prepare(`UPDATE sporty_achievement_claims SET status = ?, reviewed_by = ?, reviewed_at = ?
    WHERE id = ? AND status = 'pending' AND account_id <> ?
    RETURNING ${columns}`).bind(decision, accountId, now, id, accountId).first()
  if (!row) throw new ApiError(409, 'Der Antrag steht dir nicht zur Prüfung zur Verfügung.')
  return { claim: forClient(row) }
}

export async function handleAchievements(request, url, path, env, now) {
  const db = env.DB
  const account = await currentAccount(request, db)
  const reviewer = canReview(account, env.SPORTY_MODERATOR_ACCOUNT_IDS)
  if (request.method === 'GET' && path.length === 0) return json(await overview(db, account, reviewer))

  const [resource, id] = path
  const isSubmission = request.method === 'POST' && path.length === 1 && resource === 'claims'
  const isReview = request.method === 'PATCH' && path.length === 2 && resource === 'claims' && uuid.test(id)
  const isShowcase = request.method === 'PUT' && path.length === 1 && resource === 'showcase'
  if (!isSubmission && !isReview && !isShowcase) throw new ApiError(404, 'Diese Trophäen-Aktion wurde nicht gefunden.')
  if (!account) throw new ApiError(401, 'Melde dich für einen Trophäen-Beleg mit deinem Sporty-Konto an.')
  if (isReview && !reviewer) throw new ApiError(403, 'Dein Konto hat keine Berechtigung zur Prüfung.')
  const fields = await body(request, url)
  if (isShowcase) return json(await saveShowcase(db, account.id, fields.badges))
  return isSubmission
    ? json(await submitClaim(db, account.id, fields, now), 201)
    : json(await reviewClaim(db, account.id, id, fields.decision, now))
}
