const utc = () => new Date().toISOString()
const sinceYesterday = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const tokenPattern = /^[0-9a-f]{64}$/
const bodyLimit = 8192
const displayDatePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/

class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function json(data, status = 200, cookie) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
  if (cookie) headers['Set-Cookie'] = cookie
  return Response.json(data, { status, headers })
}

const notFound = () => new ApiError(404, 'Diese Runde oder Gruppe wurde nicht gefunden.')
const forbidden = () => new ApiError(403, 'Diese Aktion ist für dieses Gerät nicht verfügbar.')

async function body(request, url) {
  if (request.headers.get('Origin') !== url.origin) throw forbidden()
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'Die Anfrage muss als JSON gesendet werden.')
  }
  if (!request.body) throw new ApiError(400, 'Die Anfrage ist leer.')
  if (Number(request.headers.get('Content-Length')) > bodyLimit) throw new ApiError(413, 'Die Anfrage ist zu groß.')

  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let data = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > bodyLimit) {
      await reader.cancel()
      throw new ApiError(413, 'Die Anfrage ist zu groß.')
    }
    data += decoder.decode(value, { stream: true })
  }

  let parsed
  try { parsed = JSON.parse(data + decoder.decode()) } catch { throw new ApiError(400, 'Ungültige Anfrage.') }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ApiError(400, 'Ungültige Anfrage.')
  }
  return parsed
}

const bytesToHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

async function session(request, url, create = false) {
  const secure = url.protocol === 'https:'
  const name = secure ? '__Host-sporty_pilot_session' : 'sporty_pilot_session'
  const key = request.headers.get('Cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(name + '='))?.slice(name.length + 1)
  const existing = key && tokenPattern.test(key)
  if (!existing && !create) return { hash: null }
  const token = existing ? key : bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return {
    hash: bytesToHex(new Uint8Array(digest)),
    cookie: existing ? undefined : `${name}=${token}; Path=/; Max-Age=15552000; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`,
  }
}

function line(value, label, min, max) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text.length < min || text.length > max || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(text)) {
    throw new ApiError(400, `${label} muss ${min} bis ${max} Zeichen in einer Zeile enthalten.`)
  }
  return text
}

function integer(value, label, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new ApiError(400, `${label} muss zwischen ${min} und ${max} liegen.`)
  }
  return value
}

function roundInput(fields) {
  const timestamp = typeof fields.startsAt === 'string' && displayDatePattern.test(fields.startsAt) ? Date.parse(fields.startsAt) : NaN
  const now = Date.now()
  if (!Number.isFinite(timestamp) || timestamp <= now || timestamp > now + 366 * 86400000) {
    throw new ApiError(400, 'Wähle einen Termin in der Zukunft innerhalb der nächsten zwölf Monate.')
  }
  return {
    startsAt: new Date(timestamp).toISOString(),
    durationMinutes: integer(fields.durationMinutes, 'Die Dauer in Minuten', 15, 360),
    venue: line(fields.venue, 'Der Treffpunkt', 2, 120),
    address: line(fields.address, 'Die Adresse', 3, 160),
    level: line(fields.level, 'Das Niveau', 2, 60),
    capacity: integer(fields.capacity, 'Die Zahl der Plätze', 1, 40),
    costCents: integer(fields.costCents, 'Die Kosten in Cent', 0, 100000),
  }
}

const stmt = (db, sql, ...args) => db.prepare(sql).bind(...args)
const first = (db, sql, ...args) => stmt(db, sql, ...args).first()
const all = async (db, sql, ...args) => (await stmt(db, sql, ...args).all()).results
const changes = (result) => Number(result.meta?.changes || 0)

const groupForViewer = (row) => ({
  id: row.id,
  title: row.title,
  hostName: row.host_name,
  sport: row.sport,
})
const requestForViewer = (row) => row ? { id: row.id, name: row.name, status: row.status } : null
const roundForViewer = (row, now) => ({
  id: row.id,
  groupId: row.group_id,
  startsAt: row.starts_at,
  durationMinutes: row.duration_minutes,
  venue: row.venue,
  address: row.address,
  level: row.level,
  capacity: row.capacity,
  costCents: row.cost_cents,
  openSpots: row.state === 'scheduled' && row.starts_at > now ? Math.max(0, row.capacity - row.accepted) : 0,
  state: row.state,
})

const acceptedCount = `(SELECT count(*) FROM pilot_requests q WHERE q.round_id = r.id AND q.status = 'accepted')`

async function myActivity(db, hash) {
  if (!hash) return { groups: [], requests: [] }
  const [groups, requests] = await Promise.all([
    all(db, 'SELECT id, title, host_name, sport FROM pilot_groups WHERE owner_hash = ? ORDER BY created_at DESC LIMIT 100', hash),
    all(db, `SELECT x.id, x.name, x.status, r.id AS round_id, r.starts_at, r.state, g.title
      FROM pilot_requests x JOIN pilot_rounds r ON x.round_id = r.id JOIN pilot_groups g ON r.group_id = g.id
      WHERE x.visitor_hash = ? ORDER BY r.starts_at DESC LIMIT 100`, hash),
  ])
  return {
    groups: groups.map(groupForViewer),
    requests: requests.map((row) => ({
      ...requestForViewer(row), roundId: row.round_id, groupTitle: row.title, startsAt: row.starts_at, roundState: row.state,
    })),
  }
}

async function groupPage(db, groupId, hash, now) {
  const group = await first(db, 'SELECT * FROM pilot_groups WHERE id = ?', groupId)
  if (!group) throw notFound()
  const rounds = await all(db, `SELECT r.*, ${acceptedCount} AS accepted FROM pilot_rounds r
    WHERE r.group_id = ? ORDER BY (r.starts_at >= ?) DESC,
    CASE WHEN r.starts_at >= ? THEN r.starts_at END ASC, r.starts_at DESC LIMIT 100`, groupId, now, now)
  return { group: groupForViewer(group), isHost: hash === group.owner_hash, rounds: rounds.map((r) => roundForViewer(r, now)) }
}

async function findRound(db, roundId) {
  const record = await first(db, `SELECT r.*, ${acceptedCount} AS accepted, g.owner_hash, g.title, g.host_name, g.sport
    FROM pilot_rounds r JOIN pilot_groups g ON g.id = r.group_id WHERE r.id = ?`, roundId)
  if (!record) throw notFound()
  return record
}

async function roundPage(db, roundId, hash, now) {
  const record = await findRound(db, roundId)
  const isHost = hash === record.owner_hash
  const [mine, requests, next] = await Promise.all([
    hash && !isHost ? first(db, 'SELECT id, name, status FROM pilot_requests WHERE round_id = ? AND visitor_hash = ?', roundId, hash) : null,
    isHost ? all(db, `SELECT id, name, status FROM pilot_requests WHERE round_id = ?
      ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END, created_at LIMIT 100`, roundId) : [],
    first(db, `SELECT r.*, ${acceptedCount} AS accepted FROM pilot_rounds r
      WHERE r.group_id = ? AND r.state = 'scheduled' AND r.starts_at > ? AND r.starts_at > ?
      ORDER BY r.starts_at LIMIT 1`, record.group_id, record.starts_at, now),
  ])
  return {
    group: groupForViewer({ ...record, id: record.group_id }),
    round: roundForViewer(record, now),
    isHost,
    myRequest: requestForViewer(mine),
    requests: requests.map(requestForViewer),
    nextRound: next ? roundForViewer(next, now) : null,
  }
}

const roundFields = (id, groupId, round, now) => [
  id, groupId, round.startsAt, round.durationMinutes, round.venue, round.address, round.level, round.capacity, round.costCents, now,
]
const insertRound = `INSERT INTO pilot_rounds (id, group_id, starts_at, duration_minutes, venue, address, level, capacity, cost_cents, created_at)
  SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?`

async function createGroup(db, fields, hash, now) {
  if (fields.sport !== 'tennis' && fields.sport !== 'bjj') {
    throw new ApiError(400, 'Wähle Tennis oder Brazilian Jiu-Jitsu.')
  }
  const title = line(fields.title, 'Der Name der Runde', 3, 80)
  const hostName = line(fields.hostName, 'Dein Anzeigename', 2, 40)
  const round = roundInput(fields)
  const groupId = crypto.randomUUID()
  const roundId = crypto.randomUUID()
  const [groupResult] = await db.batch([
    stmt(db, `INSERT INTO pilot_groups (id, owner_hash, title, host_name, sport, created_at)
      SELECT ?, ?, ?, ?, ?, ? WHERE
      (SELECT count(*) FROM pilot_groups WHERE owner_hash = ? AND created_at > ?) < 12`,
    groupId, hash, title, hostName, fields.sport, now, hash, sinceYesterday()),
    stmt(db, insertRound + ' WHERE EXISTS (SELECT 1 FROM pilot_groups WHERE id = ?)', ...roundFields(roundId, groupId, round, now), groupId),
  ])
  if (!changes(groupResult)) throw new ApiError(429, 'Du hast heute bereits viele Gruppen erstellt.')
  return { groupId, roundId }
}

async function addRound(db, groupId, fields, hash, now) {
  const group = await first(db, 'SELECT owner_hash FROM pilot_groups WHERE id = ?', groupId)
  if (!group) throw notFound()
  if (hash !== group.owner_hash) throw forbidden()
  const round = roundInput(fields)
  const roundId = crypto.randomUUID()
  const result = await stmt(db, insertRound + `
    WHERE NOT EXISTS (SELECT 1 FROM pilot_rounds WHERE group_id = ? AND starts_at = ? AND state = 'scheduled')
      AND (SELECT count(*) FROM pilot_rounds WHERE group_id = ? AND state = 'scheduled' AND starts_at > ?) < 24
      AND (SELECT count(*) FROM pilot_rounds WHERE group_id = ? AND created_at > ?) < 32`,
  ...roundFields(roundId, groupId, round, now), groupId, round.startsAt, groupId, now, groupId, sinceYesterday()).run()

  if (!changes(result)) throw new ApiError(409, 'Es gibt bereits einen Termin zu dieser Uhrzeit oder das Terminlimit ist erreicht.')
  return { roundId }
}

async function askForSpot(db, roundId, fields, hash, now) {
  const record = await findRound(db, roundId)
  if (hash === record.owner_hash) throw forbidden()
  const previous = await first(db, 'SELECT id, status FROM pilot_requests WHERE round_id = ? AND visitor_hash = ?', roundId, hash)
  if (previous?.status === 'accepted' || previous?.status === 'pending') {
    return { requestId: previous.id, status: previous.status }
  }

  const name = line(fields.name, 'Dein Anzeigename', 2, 40)
  const requestId = previous?.id || crypto.randomUUID()
  const result = await stmt(db, `INSERT INTO pilot_requests (id, round_id, visitor_hash, name, status, created_at, updated_at)
    SELECT ?, ?, ?, ?, 'pending', ?, ?
    WHERE EXISTS (SELECT 1 FROM pilot_rounds r WHERE r.id = ? AND r.state = 'scheduled'
      AND r.starts_at > ? AND ${acceptedCount} < r.capacity)
      AND (SELECT count(*) FROM pilot_requests WHERE round_id = ?) < 100
      AND (SELECT count(*) FROM pilot_requests WHERE visitor_hash = ? AND updated_at > ?) < 24
    ON CONFLICT(round_id, visitor_hash) DO UPDATE SET
      name = excluded.name, status = 'pending', updated_at = excluded.updated_at
    WHERE pilot_requests.status = 'withdrawn'`, requestId, roundId, hash, name, now, now, roundId, now, roundId, hash, sinceYesterday()).run()

  if (changes(result)) return { requestId, status: 'pending' }
  const current = await first(db, 'SELECT id, status FROM pilot_requests WHERE round_id = ? AND visitor_hash = ?', roundId, hash)
  if (current?.status === 'pending' || current?.status === 'accepted') return { requestId: current.id, status: current.status }
  if (current?.status === 'declined') throw new ApiError(409, 'Der Gastgeber hat diese Anfrage abgelehnt.')
  throw new ApiError(409, 'Für diese Runde sind gerade keine weiteren Anfragen möglich.')
}

async function manageRequest(db, roundId, requestId, action, hash, now) {
  if (action !== 'accept' && action !== 'decline' && action !== 'withdraw') throw new ApiError(400, 'Unbekannte Aktion.')
  const record = await findRound(db, roundId)
  const entry = await first(db, 'SELECT id, visitor_hash, status FROM pilot_requests WHERE id = ? AND round_id = ?', requestId, roundId)
  if (!entry) throw notFound()
  const withdrawing = action === 'withdraw'
  if (withdrawing ? hash !== entry.visitor_hash : hash !== record.owner_hash) throw forbidden()
  const target = action === 'accept' ? 'accepted' : action === 'decline' ? 'declined' : 'withdrawn'
  if (entry.status === target) return { requestId, status: target }

  // The number of accepted spots is checked by the same SQL statement that
  // accepts the request. Two host tabs cannot both claim the final spot.
  const result = await stmt(db, `UPDATE pilot_requests SET status = ?, updated_at = ?
    WHERE id = ? AND round_id = ?
      AND (status = 'pending' OR (? = 'withdrawn' AND status = 'accepted'))
      AND EXISTS (
        SELECT 1 FROM pilot_rounds r JOIN pilot_groups g ON r.group_id = g.id
        WHERE r.id = ? AND r.state = 'scheduled'
        AND r.starts_at > ? AND (? <> 'accepted' OR ${acceptedCount} < r.capacity)
        AND ((? = 'withdrawn' AND pilot_requests.visitor_hash = ?) OR (? <> 'withdrawn' AND g.owner_hash = ?))
      )`, target, now, requestId, roundId, target, roundId, now, target, target, hash, target, hash).run()
  if (changes(result)) return { requestId, status: target }
  const after = await first(db, 'SELECT status FROM pilot_requests WHERE id = ? AND round_id = ?', requestId, roundId)
  if (after?.status === target) return { requestId, status: target }
  throw new ApiError(409, 'Diese Anfrage kann gerade nicht geändert werden. Prüfe, ob die Runde voll ist oder abgesagt wurde.')
}

async function cancelRound(db, roundId, hash, now) {
  const record = await findRound(db, roundId)
  if (hash !== record.owner_hash) throw forbidden()
  if (record.state !== 'cancelled') {
    const result = await stmt(db, "UPDATE pilot_rounds SET state = 'cancelled' WHERE id = ? AND state = 'scheduled' AND starts_at > ?", roundId, now).run()
    if (!changes(result) && (await findRound(db, roundId)).state !== 'cancelled') {
      throw new ApiError(409, 'Die Runde hat bereits begonnen und kann nicht mehr abgesagt werden.')
    }
  }
  return { roundId, state: 'cancelled' }
}

export async function handleApi(request, env) {
  const url = new URL(request.url)
  const segments = url.pathname.split('/').slice(2)
  const [resource, id, action, entry] = segments
  const method = request.method
  const now = utc()
  const db = env.DB
  try {
    if (!db) throw new ApiError(503, 'Sporty ist gerade nicht mit der Rundendatenbank verbunden.')

    if (method === 'GET') {
      const { hash } = await session(request, url)
      if (segments.length === 1 && resource === 'me') return json(await myActivity(db, hash))
      if (segments.length === 2 && idPattern.test(id)) {
        if (resource === 'groups') return json(await groupPage(db, id, hash, now))
        if (resource === 'rounds') return json(await roundPage(db, id, hash, now))
      }
      throw notFound()
    }

    if (method !== 'POST' && method !== 'PATCH') throw new ApiError(405, 'Diese Anfrage wird nicht unterstützt.')
    const fields = await body(request, url)
    if (method === 'POST' && resource === 'groups' && segments.length === 1) {
      const { hash, cookie } = await session(request, url, true)
      return json(await createGroup(db, fields, hash, now), 201, cookie)
    }
    if (!idPattern.test(id)) throw notFound()
    if (method === 'POST' && resource === 'rounds' && action === 'requests' && segments.length === 3) {
      const { hash, cookie } = await session(request, url, true)
      return json(await askForSpot(db, id, fields, hash, now), 201, cookie)
    }
    const { hash } = await session(request, url)
    if (!hash) throw forbidden()
    if (method === 'POST' && resource === 'groups' && action === 'rounds' && segments.length === 3) {
      return json(await addRound(db, id, fields, hash, now), 201)
    }
    if (method === 'POST' && resource === 'rounds' && action === 'cancel' && segments.length === 3) return json(await cancelRound(db, id, hash, now))
    if (method === 'PATCH' && resource === 'rounds' && action === 'requests' && segments.length === 4 && idPattern.test(entry)) {
      return json(await manageRequest(db, id, entry, fields.action, hash, now))
    }
    throw notFound()
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status)
    console.error('Sporty pilot API request failed', resource, method, error?.name)
    return json({ error: 'Sporty kann diese Anfrage gerade nicht verarbeiten. Bitte versuche es erneut.' }, 500)
  }
}
