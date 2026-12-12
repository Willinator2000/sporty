import berlinFullCatalog from '../../shared/venues-berlin-full.json' with { type: 'json' }
import { ApiError, json } from './http.js'

const CORE_SPORTS = new Set(['tennis', 'bjj', 'fussball', 'laufen', 'basketball'])
const VALID_ACCESS = new Set(['free', 'club', 'bookable'])

function parseBbox(raw) {
  if (!raw) return null
  const parts = raw.split(',').map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    throw new ApiError(400, 'Ungültiger Kartenausschnitt (bbox).')
  }
  const [south, west, north, east] = parts
  if (south < -90 || north > 90 || west < -180 || east > 180 || south > north || west > east) {
    throw new ApiError(400, 'Ungültige Koordinaten im Kartenausschnitt.')
  }
  return { south, west, north, east }
}

function parseNonNegativeInt(raw, fallback, max) {
  if (raw === null || raw === '') return fallback
  if (!/^\d+$/.test(raw)) throw new ApiError(400, 'Ungültiger Zahlenparameter.')
  return Math.min(Number(raw), max)
}

function rowToVenue(row) {
  let sports = [row.primary_sport]
  let tags = []
  try {
    const parsedSports = JSON.parse(row.sports_json)
    if (Array.isArray(parsedSports) && parsedSports.length) sports = parsedSports
  } catch { /* fallback to primary_sport */ }
  try {
    const parsedTags = JSON.parse(row.tags_json)
    if (Array.isArray(parsedTags)) tags = parsedTags
  } catch { /* empty tags */ }
  return {
    id: row.id,
    name: row.name,
    sports,
    city: row.city,
    district: row.district || row.city,
    address: row.address || row.city,
    position: [Number(row.lat), Number(row.lon)],
    access: row.access,
    courtCount: Number(row.court_count || 1),
    description: row.description || '',
    tags,
    source: row.source_url || 'https://www.openstreetmap.org/',
    ...(row.booking_href ? { booking: { href: row.booking_href, label: row.booking_label || 'Website / Buchen' } } : {}),
    ...(row.osm_id ? { osmId: row.osm_id } : {}),
    verified: Boolean(row.verified),
  }
}

async function loadD1Venues(db, { city, sport, access, bbox }) {
  if (!db) return []
  try {
    const clauses = ['city = ?']
    const args = [city]
    if (sport) {
      clauses.push('(primary_sport = ? OR sports_json LIKE ?)')
      args.push(sport, `%"${sport}"%`)
    }
    if (access) {
      clauses.push('access = ?')
      args.push(access)
    }
    if (bbox) {
      clauses.push('lat BETWEEN ? AND ? AND lon BETWEEN ? AND ?')
      args.push(bbox.south, bbox.north, bbox.west, bbox.east)
    }
    const sql = `SELECT id, name, sports_json, primary_sport, city, district, address, lat, lon, access, court_count, description, tags_json, source_url, booking_href, booking_label, osm_id, verified
      FROM pilot_venues
      WHERE ${clauses.join(' AND ')}
      ORDER BY verified DESC, court_count DESC, name ASC
      LIMIT 2000`
    const res = await db.prepare(sql).bind(...args).all()
    return (res?.results || []).map(rowToVenue)
  } catch {
    // Table may not be migrated in an older test DB; fall back cleanly to bundled catalog.
    return []
  }
}

function matchesSearch(venue, terms) {
  if (!terms.length) return true
  const haystack = `${venue.name} ${venue.district} ${venue.address} ${venue.description} ${(venue.tags || []).join(' ')}`.toLocaleLowerCase('de')
  return terms.every((term) => haystack.includes(term))
}

export async function handleVenues(request, url, segments, db) {
  if (request.method !== 'GET') {
    throw new ApiError(405, 'Für Sportstätten sind aktuell nur Leseanfragen erlaubt.')
  }

  const city = (url.searchParams.get('city') || 'Berlin').trim() || 'Berlin'
  const directId = segments.length === 1 ? decodeURIComponent(segments[0]) : (url.searchParams.get('id')?.trim() || null)

  // Direct lookup by venue ID (used by /mitspielen?ort=<id>)
  if (directId) {
    let found = null
    if (db) {
      try {
        const row = await db.prepare('SELECT * FROM pilot_venues WHERE id = ?').bind(directId).first()
        if (row) found = rowToVenue(row)
      } catch { /* fallback below */ }
    }
    if (!found) {
      found = (berlinFullCatalog.venues || []).find((v) => v.id === directId) || null
    }
    if (!found) throw new ApiError(404, 'Diese Sportstätte wurde nicht gefunden.')
    return json({ venue: found, source: berlinFullCatalog.source, updatedAt: berlinFullCatalog.updatedAt })
  }

  const rawSport = url.searchParams.get('sport')?.trim() || ''
  if (rawSport && !CORE_SPORTS.has(rawSport)) {
    throw new ApiError(400, 'Ungültige Sportart.')
  }
  const sport = rawSport || null

  const rawAccess = url.searchParams.get('access')?.trim() || ''
  if (rawAccess && rawAccess !== 'all' && !VALID_ACCESS.has(rawAccess)) {
    throw new ApiError(400, 'Ungültiger Zugangsfilter.')
  }
  const access = rawAccess && rawAccess !== 'all' ? rawAccess : null
  const tag = url.searchParams.get('tag')?.trim() || null
  const bbox = parseBbox(url.searchParams.get('bbox'))
  const query = (url.searchParams.get('q') || '').trim()
  const terms = query ? query.toLocaleLowerCase('de').split(/\s+/).filter(Boolean) : []
  const limit = parseNonNegativeInt(url.searchParams.get('limit'), 120, 2000)
  const offset = parseNonNegativeInt(url.searchParams.get('offset'), 0, 50000)

  // Merge D1 rows (authoritative for Germany-wide & newly added venues) with bundled Berlin full OSM catalog
  const d1Rows = await loadD1Venues(db, { city, sport, access, bbox })
  const byId = new Map()
  for (const venue of d1Rows) byId.set(venue.id, venue)

  const bundled = city === 'Berlin' ? (berlinFullCatalog.venues || []) : []
  let cityTotal = d1Rows.length
  if (city === 'Berlin') {
    for (const venue of bundled) {
      if (!byId.has(venue.id)) {
        byId.set(venue.id, venue)
      }
    }
    cityTotal = Math.max(bundled.length, byId.size)
  }

  const filtered = []
  for (const venue of byId.values()) {
    if (venue.city !== city) continue
    if (sport && !venue.sports.includes(sport)) continue
    if (access && venue.access !== access) continue
    if (tag && !(venue.tags || []).includes(tag)) continue
    if (bbox) {
      const [lat, lon] = venue.position
      if (lat < bbox.south || lat > bbox.north || lon < bbox.west || lon > bbox.east) continue
    }
    if (!matchesSearch(venue, terms)) continue
    filtered.push(venue)
  }

  // Deterministic ranking: verified first, exact/prefix name matches when searching, then courtCount desc, then name
  if (terms.length > 0) {
    const joined = terms.join(' ')
    filtered.sort((a, b) => {
      const aName = a.name.toLocaleLowerCase('de')
      const bName = b.name.toLocaleLowerCase('de')
      const aRank = (aName.startsWith(joined) ? 4 : aName.includes(joined) ? 2 : 0) + (a.verified ? 1 : 0)
      const bRank = (bName.startsWith(joined) ? 4 : bName.includes(joined) ? 2 : 0) + (b.verified ? 1 : 0)
      if (bRank !== aRank) return bRank - aRank
      if ((b.courtCount || 1) !== (a.courtCount || 1)) return (b.courtCount || 1) - (a.courtCount || 1)
      return a.name.localeCompare(b.name, 'de')
    })
  } else {
    filtered.sort((a, b) => {
      if (Boolean(a.verified) !== Boolean(b.verified)) return a.verified ? -1 : 1
      if ((b.courtCount || 1) !== (a.courtCount || 1)) return (b.courtCount || 1) - (a.courtCount || 1)
      return a.name.localeCompare(b.name, 'de')
    })
  }

  const page = filtered.slice(offset, offset + limit)
  return json({
    venues: page,
    total: filtered.length,
    cityTotal,
    returned: page.length,
    hasMore: offset + page.length < filtered.length,
    source: berlinFullCatalog.source,
    updatedAt: berlinFullCatalog.updatedAt,
  })
}
