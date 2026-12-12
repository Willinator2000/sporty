import { currentAccount } from './accounts.js'
import { visibleTrophyIds } from './achievements.js'
import { acceptedCount, openSpots, roundIsUpcoming } from './roundAvailability.js'
import { ApiError, body, json, line, session, verifyOrigin } from './http.js'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const postKinds = new Set(['text', 'question', 'invitation', 'photo'])
const reportReasons = new Set(['spam', 'harassment', 'other'])
const maxImageBase64 = 460800
const postRequestLimit = maxImageBase64 + 8192
const defaultCommentLimit = 50
const maxCommentLimit = 50
const ago = (now, minutes) => new Date(Date.parse(now) - minutes * 60_000).toISOString()
const stmt = (db, query, ...args) => db.prepare(query).bind(...args)
const first = (db, query, ...args) => stmt(db, query, ...args).first()
const all = async (db, query, ...args) => (await stmt(db, query, ...args).all()).results

const missing = () => new ApiError(404, 'Dieser Inhalt wurde nicht gefunden.')
const unavailable = () => new ApiError(403, 'Diese Aktion ist für dieses Profil nicht verfügbar.')
const cooldown = () => new ApiError(429, 'Du warst gerade sehr aktiv. Bitte warte etwas, bevor du es erneut versuchst.')
const anonymous = () => new ApiError(403, 'Lege zuerst deinen öffentlichen Anzeigenamen in Sporty fest.')

function sportId(value) {
  if (typeof value !== 'string') throw new ApiError(400, 'Wähle eine Sportart.')
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 60) return value
  if (value.startsWith('custom:')) return 'custom:' + line(value.slice(7), 'Der Sportname', 2, 60)
  throw new ApiError(400, 'Die Sportart ist ungültig.')
}

function content(value, label, min, max) {
  const text = typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : ''
  if (text.length < min || text.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(text)) {
    throw new ApiError(400, `${label} muss ${min} bis ${max} Zeichen enthalten.`)
  }
  return text
}

function readJpeg(image) {
  const match = typeof image === 'string' && /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(image)
  const encoded = match && match[1]
  if (!encoded || encoded.length > maxImageBase64 || encoded.length % 4) {
    throw new ApiError(400, 'Wähle ein JPEG-Foto in der zulässigen Größe.')
  }
  const bytes = Uint8Array.from(atob(encoded), (byte) => byte.charCodeAt(0))
  const end = bytes.length - 2
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[end] !== 0xff || bytes[end + 1] !== 0xd9) {
    throw new ApiError(400, 'Das Foto ist kein gültiges JPEG.')
  }
  // The client encodes fresh baseline or progressive JPEGs without metadata.
  // Read frame dimensions before serving an upload to another browser.
  let offset = 2
  while (offset + 9 < end && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1]
    const length = bytes[offset + 2] * 256 + bytes[offset + 3]
    if (length < 2 || offset + 2 + length > end) break
    if (marker === 0xc0 || marker === 0xc2) {
      const height = bytes[offset + 5] * 256 + bytes[offset + 6]
      const width = bytes[offset + 7] * 256 + bytes[offset + 8]
      if (length >= 11 && width > 0 && width <= 1600 && height > 0 && height <= 1600) return bytes
      break
    }
    if (marker === 0xda) break
    offset += 2 + length
  }
  throw new ApiError(400, 'Das JPEG-Foto darf höchstens 1600 × 1600 Pixel breit und hoch sein.')
}

async function profileIdentity(request, url, db, create = false) {
  const account = await currentAccount(request, db)
  if (account) return { column: 'account_id', key: account.id }
  const { hash, cookie } = await session(request, url, create)
  return { column: 'session_hash', key: hash, cookie }
}

async function signedProfile(request, url, db) {
  const { column, key } = await profileIdentity(request, url, db)
  return key ? first(db, `SELECT id, name FROM community_profiles WHERE ${column} = ?`, key) : null
}

async function saveProfile(request, url, db, fields) {
  const name = line(fields.name, 'Dein Anzeigename', 2, 40)
  const { column, key, cookie } = await profileIdentity(request, url, db, true)
  await stmt(db, `INSERT INTO community_profiles (id, ${column}, name) VALUES (?, ?, ?)
    ON CONFLICT (${column}) DO UPDATE SET name = excluded.name`, crypto.randomUUID(), key, name).run()
  const viewer = await first(db, `SELECT id, name FROM community_profiles WHERE ${column} = ?`, key)
  return json({ viewer }, 200, cookie)
}

const canView = (author) => `NOT EXISTS (
  SELECT 1 FROM community_blocks blocks
  WHERE (blocks.profile_id = ? AND blocks.blocked_id = ${author})
    OR (blocks.profile_id = ${author} AND blocks.blocked_id = ?)
)`
const postDetails = `SELECT p.*, author.name AS author_name,
  (SELECT count(*) FROM community_likes l WHERE l.post_id = p.id) AS likes,
  EXISTS (SELECT 1 FROM community_likes l WHERE l.post_id = p.id AND l.profile_id = ?) AS liked,
  (SELECT count(*) FROM community_comments c WHERE c.post_id = p.id AND ${canView('c.author_id')}) AS comment_count,
  r.starts_at, r.venue, r.state, r.capacity, g.title AS round_title,
  g.owner_hash AS round_owner_hash, mine.status AS round_request_status, ${acceptedCount} AS accepted
  FROM community_posts p JOIN community_profiles author ON author.id = p.author_id
  LEFT JOIN pilot_rounds r ON r.id = p.round_id
  LEFT JOIN pilot_groups g ON g.id = r.group_id
  LEFT JOIN pilot_requests mine ON mine.round_id = r.id AND mine.visitor_hash = ?`

function postForViewer(row, viewerId, roundHash, now) {
  if (!row) throw missing()
  return {
    id: row.id,
    sport: row.sport,
    kind: row.kind,
    text: row.text,
    author: row.author_name,
    authorId: row.author_id,
    createdAt: row.created_at,
    likes: row.likes,
    liked: Boolean(row.liked),
    commentCount: Number(row.comment_count ?? 0),
    own: row.author_id === viewerId,
    ...(row.round_id ? { round: {
      id: row.round_id,
      title: row.round_title,
      startsAt: row.starts_at,
      venue: row.venue,
      state: row.state,
      upcoming: roundIsUpcoming(row, now),
      openSpots: openSpots(row, now),
      isHost: roundHash === row.round_owner_hash,
      myStatus: row.round_request_status,
    } } : {}),
    ...(row.kind === 'photo' ? { mediaUrl: `/api/community/posts/${row.id}/image` } : {}),
  }
}

async function readPost(db, id, viewerId, roundHash = null, now = new Date().toISOString()) {
  const row = await first(db, `${postDetails} WHERE p.id = ? AND ${canView('p.author_id')}`, viewerId, viewerId, viewerId, roundHash, id, viewerId, viewerId)
  return postForViewer(row, viewerId, roundHash, now)
}

async function feed(db, url, viewer, roundHash, now) {
  const filters = url.searchParams.getAll('sport')
  if (filters.length > 24) throw new ApiError(400, 'Wähle höchstens 24 Sportarten für den Feed.')
  const sports = [...new Set(filters.map(sportId))]
  const matchSport = sports.length > 0 ? `AND p.sport IN (${sports.map(() => '?').join(',')})` : ''
  const id = viewer?.id ?? null
  const openOnly = url.searchParams.get('rounds') === 'open'
  const scope = openOnly
    ? `AND r.state = 'scheduled' AND r.starts_at > ? AND r.capacity > ${acceptedCount}
       AND g.owner_hash IS NOT ? AND (mine.status IS NULL OR mine.status = 'withdrawn')
       ORDER BY r.starts_at, p.id`
    : 'ORDER BY p.created_at DESC, p.id DESC'
  const rows = await all(db, `${postDetails} WHERE ${canView('p.author_id')} ${matchSport} ${scope} LIMIT 50`,
    id, id, id, roundHash, id, id, ...sports, ...(openOnly ? [now, roundHash] : []))
  return { posts: rows.map((row) => postForViewer(row, id, roundHash, now)), viewer }
}

async function publicProfile(db, id, viewerId, roundHash, now) {
  const member = await first(db, `SELECT p.id, p.name, p.account_id,
    (SELECT COUNT(*) FROM community_posts WHERE author_id = p.id) AS postCount,
    (SELECT COUNT(*) FROM community_follows WHERE followed_id = p.id) AS followerCount,
    (SELECT COUNT(*) FROM community_follows WHERE follower_id = p.id) AS followingCount,
    EXISTS (SELECT 1 FROM community_follows WHERE follower_id = ? AND followed_id = p.id) AS isFollowing
    FROM community_profiles p
    WHERE p.id = ? AND ${canView('p.id')}`, viewerId, id, viewerId, viewerId)
  if (!member) throw missing()
  const [rows, showcase] = await Promise.all([
    all(db, `${postDetails} WHERE p.author_id = ? ORDER BY p.created_at DESC, p.id DESC LIMIT 50`, viewerId, viewerId, viewerId, roundHash, id),
    visibleTrophyIds(db, member.account_id),
  ])
  const { postCount, followerCount, followingCount } = member
  return {
    profile: { id: member.id, name: member.name, showcase },
    stats: { postCount, followerCount, followingCount, isFollowing: Boolean(member.isFollowing),
      own: id === viewerId, needsProfile: !viewerId },
    posts: rows.map(row => postForViewer(row, viewerId, roundHash, now)),
  }
}

async function setFollow(db, viewerId, id, { following }) {
  if (typeof following !== 'boolean' || viewerId === id) throw new ApiError(400, 'Ungültige Folgeanfrage.')
  if (following) {
    await stmt(db, `INSERT INTO community_follows (follower_id, followed_id)
      SELECT ?, p.id FROM community_profiles p WHERE p.id = ? AND ${canView('p.id')}
      ON CONFLICT (follower_id, followed_id) DO NOTHING`, viewerId, id, viewerId, viewerId).run()
  } else {
    await stmt(db, 'DELETE FROM community_follows WHERE follower_id = ? AND followed_id = ?', viewerId, id).run()
  }
}

async function shareRound(db, request, url, id, now) {
  verifyOrigin(request, url)
  const { hash } = await session(request, url)
  const round = hash && await first(db, `SELECT r.state, r.starts_at, p.id AS post_id
    FROM pilot_rounds r JOIN pilot_groups g ON g.id = r.group_id
    LEFT JOIN community_posts p ON p.round_id = r.id
    WHERE r.id = ? AND g.owner_hash = ?`, id, hash)
  if (!round) throw missing()
  if (round.post_id) return { postId: round.post_id }
  const inactive = () => new ApiError(409, 'Du kannst nur bevorstehende Runden im Feed teilen.')
  if (!roundIsUpcoming(round, now)) throw inactive()

  const { column, key } = await profileIdentity(request, url, db)
  // Recheck ownership and the schedule when writing, in case the round changed.
  const shareable = `FROM pilot_rounds r JOIN pilot_groups g ON g.id = r.group_id
    WHERE r.id = ? AND g.owner_hash = ? AND r.state = 'scheduled' AND r.starts_at > ?`
  await db.batch([
    stmt(db, `INSERT INTO community_profiles (id, ${column}, name)
      SELECT ?, ?, g.host_name ${shareable} ON CONFLICT (${column}) DO NOTHING`,
    crypto.randomUUID(), key, id, hash, now),
    stmt(db, `INSERT INTO community_posts (id, author_id, sport, kind, text, created_at, round_id)
      SELECT ?, (SELECT id FROM community_profiles WHERE ${column} = ?), g.sport, 'invitation', g.title, ?, r.id
      ${shareable} ON CONFLICT (round_id) DO NOTHING`,
    crypto.randomUUID(), key, now, id, hash, now),
  ])
  const post = await first(db, 'SELECT id FROM community_posts WHERE round_id = ?', id)
  if (!post) throw inactive()
  return { postId: post.id }
}

async function addPost(db, viewerId, fields, now) {
  const sport = sportId(fields.sport)
  const kind = fields.kind
  if (!postKinds.has(kind)) throw new ApiError(400, 'Die Beitragsart ist ungültig.')
  const text = content(fields.text, 'Dein Beitrag', kind === 'photo' ? 0 : 1, 500)
  const id = crypto.randomUUID()
  const insert = stmt(db, `INSERT INTO community_posts (id, author_id, sport, kind, text, created_at)
    SELECT ?, ?, ?, ?, ?, ?
    WHERE (SELECT count(*) FROM community_posts WHERE author_id = ? AND created_at >= ?) < 15`,
  id, viewerId, sport, kind, text, now, viewerId, ago(now, 60))
  const result = kind === 'photo'
    ? (await db.batch([insert, stmt(db, `INSERT INTO community_post_images (post_id, bytes)
        SELECT id, ? FROM community_posts WHERE id = ?`, readJpeg(fields.image), id)]))[0]
    : await insert.run()
  if (!result.meta?.changes) throw cooldown()
  return { post: await readPost(db, id, viewerId) }
}

async function postImage(db, id, viewerId) {
  const row = await first(db, `SELECT image.bytes FROM community_post_images image
    JOIN community_posts p ON p.id = image.post_id WHERE p.id = ? AND ${canView('p.author_id')}`, id, viewerId, viewerId)
  if (!row) throw missing()
  return new Response(Uint8Array.from(row.bytes), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  })
}

async function setLike(db, id, viewerId, fields) {
  if (typeof fields.liked !== 'boolean') throw new ApiError(400, 'Die Reaktion ist ungültig.')
  if (fields.liked) {
    await stmt(db, `INSERT INTO community_likes (post_id, profile_id)
      SELECT p.id, ? FROM community_posts p WHERE p.id = ? AND ${canView('p.author_id')}
      ON CONFLICT (post_id, profile_id) DO NOTHING`, viewerId, id, viewerId, viewerId).run()
  } else {
    await stmt(db, 'DELETE FROM community_likes WHERE post_id = ? AND profile_id = ?', id, viewerId).run()
  }
  const { likes, liked } = await readPost(db, id, viewerId)
  return { likes, liked }
}

const messageForViewer = (row, viewerId) => ({
  id: row.id,
  text: row.text,
  createdAt: row.created_at,
  own: row.sender_id === viewerId,
})

async function messagePeer(db, viewerId, peerId) {
  if (!uuid.test(peerId) || peerId === viewerId) throw missing()
  const peer = await first(db, `SELECT p.id, p.name FROM community_profiles p
    WHERE p.id = ? AND ${canView('p.id')}`, peerId, viewerId, viewerId)
  if (!peer) throw missing()
  return peer
}

async function messages(db, url, viewer) {
  if (url.searchParams.has('with')) {
    const peer = await messagePeer(db, viewer?.id ?? null, url.searchParams.get('with'))
    if (!viewer) return { viewer, peer, messages: [] }
    const rows = await all(db, `SELECT id, sender_id, text, created_at FROM community_messages
      WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
      ORDER BY created_at DESC, id DESC LIMIT 100`, viewer.id, peer.id, peer.id, viewer.id)
    return { viewer, peer, messages: rows.reverse().map((row) => messageForViewer(row, viewer.id)) }
  }
  if (!viewer) return { viewer, conversations: [] }
  const rows = await all(db, `WITH participants AS (
    SELECT *, CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END AS peer_id
    FROM community_messages WHERE sender_id = ? OR recipient_id = ?
  ), ranked AS (
    SELECT *, row_number() OVER (PARTITION BY peer_id ORDER BY created_at DESC, id DESC) AS position FROM participants
  )
  SELECT p.id, p.name, ranked.text, ranked.created_at, ranked.sender_id
  FROM ranked JOIN community_profiles p ON p.id = ranked.peer_id
  WHERE ranked.position = 1 AND ${canView('p.id')}
  ORDER BY ranked.created_at DESC, ranked.id DESC LIMIT 50`, viewer.id, viewer.id, viewer.id, viewer.id, viewer.id)
  const conversations = rows.map((row) => ({ ...messageForViewer(row, viewer.id), name: row.name }))
  return { viewer, conversations }
}

async function sendMessage(db, viewerId, fields, now) {
  const peer = await messagePeer(db, viewerId, fields.recipientId)
  const text = content(fields.text, 'Deine Nachricht', 1, 1000)
  const id = crypto.randomUUID()
  const result = await stmt(db, `INSERT INTO community_messages (id, sender_id, recipient_id, text, created_at)
    SELECT ?, ?, p.id, ?, ? FROM community_profiles p WHERE p.id = ? AND ${canView('p.id')}
      AND (SELECT count(*) FROM community_messages WHERE sender_id = ? AND created_at >= ?) < 60`,
  id, viewerId, text, now, peer.id, viewerId, viewerId, viewerId, ago(now, 10)).run()
  if (!result.meta?.changes) throw cooldown()
  return { message: { id, text, createdAt: now, own: true } }
}

async function setBlock(db, viewerId, fields) {
  const { profileId, blocked } = fields
  if (typeof blocked !== 'boolean' || !uuid.test(profileId) || profileId === viewerId) {
    throw new ApiError(400, 'Die Sperre für dieses Profil ist ungültig.')
  }
  if (blocked) {
    await db.batch([
      stmt(db, `INSERT INTO community_blocks (profile_id, blocked_id)
      SELECT ?, p.id FROM community_profiles p WHERE p.id = ?
      ON CONFLICT (profile_id, blocked_id) DO NOTHING`, viewerId, profileId),
      stmt(db, `DELETE FROM community_follows WHERE (follower_id = ? AND followed_id = ?)
        OR (follower_id = ? AND followed_id = ?)`, viewerId, profileId, profileId, viewerId),
    ])
  } else {
    await stmt(db, 'DELETE FROM community_blocks WHERE profile_id = ? AND blocked_id = ?', viewerId, profileId).run()
  }
  return { ok: true }
}

async function reportPost(db, id, viewerId, fields, now) {
  if (!reportReasons.has(fields.reason)) throw new ApiError(400, 'Wähle einen gültigen Grund für die Meldung.')
  const post = await readPost(db, id, viewerId)
  if (post.own) throw unavailable()
  await stmt(db, `INSERT INTO community_reports (post_id, profile_id, reason, created_at) VALUES (?, ?, ?, ?)
    ON CONFLICT (post_id, profile_id) DO NOTHING`, id, viewerId, fields.reason, now).run()
  return { ok: true }
}

const commentForViewer = (row, viewerId) => ({
  id: row.id,
  postId: row.post_id,
  author: row.author_name,
  authorId: row.author_id,
  text: row.text,
  createdAt: row.created_at,
  own: row.author_id === viewerId,
})

async function visiblePostForComments(db, postId, viewerId) {
  const post = await first(db, `SELECT p.id FROM community_posts p
    WHERE p.id = ? AND ${canView('p.author_id')}`, postId, viewerId, viewerId)
  if (!post) throw missing()
}

async function visibleCommentCount(db, postId, viewerId) {
  const row = await first(db, `SELECT count(*) AS total FROM community_comments c
    WHERE c.post_id = ? AND ${canView('c.author_id')}`, postId, viewerId, viewerId)
  return Number(row?.total ?? 0)
}

async function listComments(db, url, postId, viewer) {
  const viewerId = viewer?.id ?? null
  await visiblePostForComments(db, postId, viewerId)
  const rawLimit = url.searchParams.get('limit')
  let limit = defaultCommentLimit
  if (rawLimit !== null) {
    if (!/^[1-9]\d*$/.test(rawLimit)) throw new ApiError(400, 'Das Kommentarlimit ist ungültig.')
    limit = Math.min(Number(rawLimit), maxCommentLimit)
  }
  const rows = await all(db, `SELECT c.id, c.post_id, c.author_id, author.name AS author_name, c.text, c.created_at
    FROM community_comments c
    JOIN community_profiles author ON author.id = c.author_id
    WHERE c.post_id = ? AND ${canView('c.author_id')}
    ORDER BY c.created_at DESC, c.rowid DESC LIMIT ?`, postId, viewerId, viewerId, limit)
  const commentCount = await visibleCommentCount(db, postId, viewerId)
  return {
    comments: rows.reverse().map((row) => commentForViewer(row, viewerId)),
    commentCount,
    viewer,
  }
}

async function addComment(db, postId, viewer, fields, now) {
  await visiblePostForComments(db, postId, viewer.id)
  const text = content(fields.text, 'Dein Kommentar', 1, 500)
  const commentId = crypto.randomUUID()
  const result = await stmt(db, `INSERT INTO community_comments (id, post_id, author_id, text, created_at)
    SELECT ?, p.id, ?, ?, ?
    FROM community_posts p
    WHERE p.id = ? AND ${canView('p.author_id')}
      AND (SELECT count(*) FROM community_comments WHERE author_id = ? AND created_at >= ?) < 30`,
  commentId, viewer.id, text, now, postId, viewer.id, viewer.id, viewer.id, ago(now, 10)).run()
  if (!result.meta?.changes) {
    await visiblePostForComments(db, postId, viewer.id)
    throw cooldown()
  }
  const commentCount = await visibleCommentCount(db, postId, viewer.id)
  return {
    comment: {
      id: commentId,
      postId,
      author: viewer.name,
      authorId: viewer.id,
      text,
      createdAt: now,
      own: true,
    },
    commentCount,
  }
}

async function deleteComment(db, postId, commentId, viewerId) {
  await visiblePostForComments(db, postId, viewerId)
  const row = await first(db, 'SELECT id, author_id FROM community_comments WHERE id = ? AND post_id = ?', commentId, postId)
  if (!row) throw missing()
  if (row.author_id !== viewerId) throw unavailable()
  const result = await stmt(db, 'DELETE FROM community_comments WHERE id = ? AND post_id = ? AND author_id = ?', commentId, postId, viewerId).run()
  if (!result.meta?.changes) throw missing()
  const commentCount = await visibleCommentCount(db, postId, viewerId)
  return { ok: true, commentCount }
}

export async function handleCommunity(request, url, path, db, now) {
  const [resource, id, action, commentId] = path
  const method = request.method
  const postRoute = resource === 'posts' && uuid.test(id)
  if (method === 'POST' && path.length === 1 && resource === 'profile') {
    return saveProfile(request, url, db, await body(request, url))
  }

  if (method === 'POST' && path.length === 3 && resource === 'rounds' && uuid.test(id) && action === 'share') {
    return json(await shareRound(db, request, url, id, now))
  }

  const viewer = await signedProfile(request, url, db)
  const viewerId = viewer?.id ?? null
  if (method === 'GET') {
    const { hash } = await session(request, url)
    if (path.length === 1 && resource === 'profile') return json({ viewer })
    if (path.length === 2 && resource === 'profiles' && uuid.test(id)) return json(await publicProfile(db, id, viewerId, hash, now))
    if (path.length === 1 && resource === 'feed') return json(await feed(db, url, viewer, hash, now))
    if (path.length === 1 && resource === 'messages') return json(await messages(db, url, viewer))
    if (path.length === 1 && resource === 'blocks') {
      const blocked = viewerId ? await all(db, `SELECT p.id, p.name FROM community_blocks b
        JOIN community_profiles p ON p.id = b.blocked_id WHERE b.profile_id = ?
        ORDER BY p.name, p.id`, viewerId) : []
      return json({ blocked })
    }
    if (postRoute && path.length === 2) return json({ post: await readPost(db, id, viewerId, hash, now), viewer })
    if (postRoute && path.length === 3 && action === 'image') return postImage(db, id, viewerId)
    if (postRoute && path.length === 3 && action === 'comments') return json(await listComments(db, url, id, viewer))
    throw missing()
  }

  verifyOrigin(request, url)
  if (!viewerId) throw anonymous()
  if (method === 'POST' && path.length === 1 && resource === 'posts') {
    return json(await addPost(db, viewerId, await body(request, url, postRequestLimit), now), 201)
  }
  if (method === 'POST' && path.length === 1 && resource === 'messages') {
    return json(await sendMessage(db, viewerId, await body(request, url), now), 201)
  }
  if (method === 'POST' && path.length === 2 && resource === 'follows' && uuid.test(id)) {
    await setFollow(db, viewerId, id, await body(request, url))
    const { hash } = await session(request, url)
    return json(await publicProfile(db, id, viewerId, hash, now))
  }
  if (method === 'POST' && path.length === 1 && resource === 'blocks') {
    return json(await setBlock(db, viewerId, await body(request, url)))
  }
  if (method === 'POST' && postRoute && path.length === 3 && action === 'report') {
    return json(await reportPost(db, id, viewerId, await body(request, url), now))
  }
  if (method === 'POST' && postRoute && path.length === 3 && action === 'comments') {
    return json(await addComment(db, id, viewer, await body(request, url), now), 201)
  }
  if (method === 'PATCH' && postRoute && path.length === 3 && action === 'like') {
    return json(await setLike(db, id, viewerId, await body(request, url)))
  }
  if (method === 'DELETE' && postRoute && path.length === 2) {
    const result = await stmt(db, 'DELETE FROM community_posts WHERE id = ? AND author_id = ?', id, viewerId).run()
    if (!result.meta?.changes) throw unavailable()
    return json({ ok: true })
  }
  if (method === 'DELETE' && postRoute && path.length === 4 && action === 'comments' && uuid.test(commentId)) {
    return json(await deleteComment(db, id, commentId, viewerId))
  }
  throw missing()
}
