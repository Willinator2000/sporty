#!/usr/bin/env node
/**
 * Sporty OpenStreetMap Venue Importer
 * Fetches real clubs, courts, pitches, tracks & BJJ gyms from OpenStreetMap (ODbL),
 * clusters multi-court complexes into single clean venues with courtCount,
 * classifies free/club/bookable access, and merges curated Sporty verified venues on top.
 *
 * Usage:
 *   node scripts/import-osm-venues.mjs [--region=berlin] [--dry-run] [--out=shared/venues-berlin-full.json]
 */

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

export const REGIONS = {
  berlin: { city: 'Berlin', bbox: [52.338, 13.088, 52.675, 13.761] },
  hamburg: { city: 'Hamburg', bbox: [53.395, 9.730, 53.740, 10.325] },
  muenchen: { city: 'München', bbox: [48.061, 11.360, 48.248, 11.723] },
  koeln: { city: 'Köln', bbox: [50.830, 6.772, 51.085, 7.162] },
  frankfurt: { city: 'Frankfurt am Main', bbox: [50.015, 8.472, 50.227, 8.800] },
}

const BERLIN_DISTRICTS = [
  ['Mitte', 52.5200, 13.4050],
  ['Tiergarten', 52.5145, 13.3501],
  ['Wedding', 52.5488, 13.3660],
  ['Moabit', 52.5286, 13.3420],
  ['Prenzlauer Berg', 52.5389, 13.4244],
  ['Pankow', 52.5693, 13.4024],
  ['Weißensee', 52.5535, 13.4628],
  ['Friedrichshain', 52.5158, 13.4543],
  ['Kreuzberg', 52.4991, 13.4033],
  ['Neukölln', 52.4812, 13.4351],
  ['Britz', 52.4480, 13.4430],
  ['Rudow', 52.4210, 13.4950],
  ['Treptow', 52.4840, 13.4790],
  ['Köpenick', 52.4460, 13.5750],
  ['Lichtenberg', 52.5146, 13.4982],
  ['Karlshorst', 52.4830, 13.5260],
  ['Marzahn', 52.5430, 13.5620],
  ['Hellersdorf', 52.5360, 13.6060],
  ['Charlottenburg', 52.5166, 13.3041],
  ['Wilmersdorf', 52.4875, 13.3180],
  ['Grunewald', 52.4860, 13.2680],
  ['Schöneberg', 52.4836, 13.3550],
  ['Friedenau', 52.4710, 13.3290],
  ['Tempelhof', 52.4675, 13.3860],
  ['Mariendorf', 52.4390, 13.3880],
  ['Steglitz', 52.4565, 13.3210],
  ['Lichterfelde', 52.4370, 13.3110],
  ['Zehlendorf', 52.4340, 13.2590],
  ['Wannsee', 52.4210, 13.1640],
  ['Spandau', 52.5360, 13.2000],
  ['Kladow', 52.4530, 13.1440],
  ['Reinickendorf', 52.5670, 13.3320],
  ['Tegel', 52.5840, 13.2850],
  ['Frohnau', 52.6330, 13.2900],
  ['Hermsdorf', 52.6170, 13.3100],
  ['Niederschönhausen', 52.5840, 13.3950],
]

const CLUB_NAME_RE = /\b(e\.?\s*v\.?|tc|ltc|lttc|btc|itc|sc|sv|fc|tsv|vfb|bsc|tus|sg|tsg|spvgg|verein|club|tennisclub|sportclub|sportverein|rot-weiß|blau-weiß|grün-weiß)\b/i
const BJJ_HINT_RE = /\b(bjj|jiu[\s-]?jitsu|grappling|luta\s*livre|mma|no[\s-]?gi|open\s*mat|fenriz|hilti|checkmat|gracie|10th\s*planet|alliance|carlson|atos|rocha|ringside)\b/i
const NON_BJJ_ONLY_RE = /\b(karate|aikido|kung[\s_]?fu|taekwondo|tai[\s_]?chi|taijiquan|kendo|wing[\s_]?chun|krav[\s_]?maga|capoeira|boxing|boxen|fechten|fencing|kyudo)\b/i

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180
  const R = 6371000
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function normalizeName(value) {
  return String(value || '')
    .toLocaleLowerCase('de')
    .replace(/[„“"'’`´.,()/-]/g, ' ')
    .replace(/\b(e\s*v|berlin)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function slugify(value) {
  return String(value || '')
    .toLocaleLowerCase('de')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
}

export function extractSportsFromOsmTags(tags = {}) {
  const rawSport = String(tags.sport || '').toLowerCase()
  const tokens = rawSport.split(/[;,\s]+/).filter(Boolean)
  const nameAndDesc = `${tags.name || ''} ${tags.operator || ''} ${tags.description || ''}`
  const found = new Set()

  for (const token of tokens) {
    if (token === 'tennis') found.add('tennis')
    if (token === 'soccer' || token === 'football') found.add('fussball')
    if (token === 'basketball') found.add('basketball')
    if (token === 'running' || token === 'athletics') found.add('laufen')
    if (token === 'bjj' || token === 'jiu_jitsu' || token === 'brazilian_jiu_jitsu' || token === 'grappling') {
      found.add('bjj')
    }
  }

  if (tags.leisure === 'track' && !/horse|motor|kart|cycling|bmx|ice|ski/.test(rawSport)) {
    found.add('laufen')
  }

  if (!found.has('bjj') && (tokens.includes('martial_arts') || tags.amenity === 'dojo' || tags.leisure === 'fitness_centre' || tags.leisure === 'sports_centre' || tags.club === 'sport' || BJJ_HINT_RE.test(tags.name || ''))) {
    if (BJJ_HINT_RE.test(nameAndDesc) && !tags.shop && !tags.highway) {
      found.add('bjj')
    }
  }

  return [...found]
}

function nearestBerlinDistrict(lat, lon) {
  let best = 'Berlin'
  let bestDist = Infinity
  for (const [name, dLat, dLon] of BERLIN_DISTRICTS) {
    const dist = haversineMeters(lat, lon, dLat, dLon)
    if (dist < bestDist) {
      bestDist = dist
      best = name
    }
  }
  return best
}

function buildAddress(tags, city, district) {
  const street = tags['addr:street']?.trim()
  const house = tags['addr:housenumber']?.trim()
  const postcode = tags['addr:postcode']?.trim()
  const addrCity = tags['addr:city']?.trim() || city
  if (street) {
    const line1 = house ? `${street} ${house}` : street
    return postcode ? `${line1}, ${postcode} ${addrCity}` : `${line1}, ${addrCity}`
  }
  return district && district !== city ? `${district}, ${city}` : city
}

function safeHttpsUrl(raw) {
  if (!raw || typeof raw !== 'string') return null
  const candidate = raw.trim().startsWith('http') ? raw.trim() : `https://${raw.trim()}`
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol === 'http:') parsed.protocol = 'https:'
    if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) return null
    return parsed.href
  } catch {
    return null
  }
}

export function classifyOsmAccess(tags, sport, isNamedFacility) {
  const access = String(tags.access || '').toLowerCase()
  const fee = String(tags.fee || '').toLowerCase()
  const nameOp = `${tags.name || ''} ${tags.operator || ''}`
  const website = safeHttpsUrl(tags.website || tags['contact:website'])

  if (sport === 'bjj') {
    return CLUB_NAME_RE.test(nameOp) ? 'club' : 'bookable'
  }
  if (access === 'private' || access === 'members' || tags.club === 'sport' || CLUB_NAME_RE.test(nameOp)) {
    return 'club'
  }
  if (fee === 'yes' || (tags.leisure === 'sports_centre' && website)) {
    return 'bookable'
  }
  if (access === 'yes' || access === 'public' || access === 'permissive' || fee === 'no' || !isNamedFacility) {
    return 'free'
  }
  return website ? 'club' : 'free'
}

function deriveTags(osmTags, sport, access) {
  const out = new Set()
  if (osmTags.indoor === 'yes' || osmTags.covered === 'yes' || osmTags.building) out.add('Halle')
  else out.add('Draußen')
  if (sport === 'laufen' && (osmTags.leisure === 'track' || osmTags.surface === 'tartan')) out.add('Laufbahn')
  if (sport === 'basketball' && access === 'free') out.add('Freiplatz')
  if (sport === 'fussball' && access === 'free') out.add('Kleinfeld')
  if (sport === 'bjj') {
    out.add('Gi')
    out.add('No-Gi')
  }
  return [...out]
}

function fallbackFacilityName(sport, district, street, access) {
  const base =
    sport === 'tennis' ? (access === 'free' ? 'Öffentliche Tennisanlage' : 'Tennisanlage')
    : sport === 'fussball' ? (access === 'free' ? 'Bolzplatz / Fußballplatz' : 'Sportplatz Fußball')
    : sport === 'basketball' ? (access === 'free' ? 'Basketball-Freiplatz' : 'Basketballplatz')
    : sport === 'laufen' ? 'Laufbahn / Sportanlage'
    : 'BJJ & Grappling Gym'
  const place = street || district
  return place ? `${base} · ${place}` : base
}

function defaultDescription(sport, access, courtCount, osmTags) {
  const surfaceMap = {
    clay: 'Sand',
    grass: 'Rasen',
    artificial_turf: 'Kunstrasen',
    asphalt: 'Asphalt',
    tartan: 'Tartanbahn',
    hard: 'Hartplatz',
    concrete: 'Beton',
    rubber: 'Kunststoff',
  }
  const surface = surfaceMap[String(osmTags.surface || '').toLowerCase()]
  const parts = []
  if (courtCount > 1) {
    parts.push(`${courtCount} ${sport === 'laufen' ? 'Bahnen/Bereiche' : 'Plätze'}`)
  }
  if (surface) parts.push(`Belag: ${surface}`)
  if (osmTags.lit === 'yes') parts.push('Flutlicht')
  if (access === 'free') parts.push('Öffentlich nutzbar (OpenStreetMap)')
  else if (access === 'club') parts.push('Vereinsanlage (OpenStreetMap)')
  else parts.push('Sportanlage (OpenStreetMap)')
  return parts.join(' · ') + '.'
}

export function buildOverpassQuery(bbox) {
  const b = bbox.join(',')
  return `[out:json][timeout:60];
(
  nwr["sport"~"^(tennis|soccer|basketball|running|athletics|jiu_jitsu|bjj|grappling|brazilian_jiu_jitsu|martial_arts)$"]["leisure"~"^(pitch|sports_centre|stadium|track|fitness_centre)$"](${b});
  nwr["club"="sport"]["sport"~"^(tennis|soccer|basketball|running|athletics|jiu_jitsu|bjj|grappling|brazilian_jiu_jitsu|martial_arts)$"](${b});
  nwr["sport"~"jiu_jitsu|bjj|grappling"](${b});
  nwr["amenity"="dojo"](${b});
  nwr["name"~"BJJ|Jiu.?Jitsu|Grappling|Luta.?Livre|Fenriz|Hilti|Checkmat|Spitfire|Gracie",i](${b});
);
out center tags;`
}

export function mergeAndClusterOsmElements(elements, curatedVenues, regionConfig) {
  const { city } = regionConfig
  const nowIso = new Date().toISOString()

  // 1. Normalize raw OSM elements into per-sport candidates
  const namedBySport = new Map()
  const unnamedBySport = new Map()
  for (const sport of ['tennis', 'bjj', 'fussball', 'laufen', 'basketball']) {
    namedBySport.set(sport, [])
    unnamedBySport.set(sport, [])
  }

  for (const el of elements || []) {
    const lat = el.lat ?? el.center?.lat
    const lon = el.lon ?? el.center?.lon
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
    const tags = el.tags || {}
    // Skip private schoolyards or explicitly inaccessible private residential courts
    if (tags.access === 'no') continue
    if (tags.amenity === 'school' && !tags.name) continue

    const sports = extractSportsFromOsmTags(tags)
    if (!sports.length) continue

    const rawName = (tags.name || tags.operator || '').trim()
    const isNamedFacility = Boolean(
      rawName &&
      rawName.length >= 3 &&
      !/^(platz|court|feld|field|pitch)\s*\d*$/i.test(rawName),
    )

    for (const sport of sports) {
      const entry = {
        osmId: `${el.type}/${el.id}`,
        lat,
        lon,
        tags,
        name: rawName,
        isNamedFacility,
        courtCount: 1,
      }
      if (isNamedFacility) namedBySport.get(sport).push(entry)
      else unnamedBySport.get(sport).push(entry)
    }
  }

  // 2. Deduplicate named facilities of the same sport within 140m (or same normalized name within 350m)
  const facilities = []

  for (const sport of ['tennis', 'bjj', 'fussball', 'laufen', 'basketball']) {
    const namedList = namedBySport.get(sport)
    // Prefer sports_centre / club / stadium over individual named pitches
    namedList.sort((a, b) => {
      const score = (e) =>
        (e.tags.leisure === 'sports_centre' || e.tags.club === 'sport' || e.tags.leisure === 'stadium' ? 4 : 0) +
        (e.tags.website || e.tags['contact:website'] ? 2 : 0) +
        (e.tags['addr:street'] ? 1 : 0)
      return score(b) - score(a)
    })

    const groupedNamed = []
    for (const item of namedList) {
      const norm = normalizeName(item.name)
      const match = groupedNamed.find((existing) => {
        const dist = haversineMeters(existing.lat, existing.lon, item.lat, item.lon)
        if (dist <= 130) return true
        if (norm.length >= 4 && normalizeName(existing.name) === norm && dist <= 350) return true
        return false
      })
      if (match) {
        if (item.tags.leisure === 'pitch' || item.tags.leisure === 'track') {
          match.courtCount += 1
        }
        // Enrich missing address/website
        if (!match.tags['addr:street'] && item.tags['addr:street']) {
          match.tags = { ...item.tags, ...match.tags }
        }
      } else {
        groupedNamed.push({ ...item })
      }
    }

    // 3. Attach unnamed pitches within 150m to their enclosing/nearest named facility
    const leftoverUnnamed = []
    for (const pitch of unnamedBySport.get(sport)) {
      let nearest = null
      let nearestDist = 150
      for (const fac of groupedNamed) {
        const dist = haversineMeters(fac.lat, fac.lon, pitch.lat, pitch.lon)
        if (dist < nearestDist) {
          nearestDist = dist
          nearest = fac
        }
      }
      if (nearest) {
        nearest.courtCount += 1
        if (!nearest.tags.surface && pitch.tags.surface) nearest.tags.surface = pitch.tags.surface
        if (pitch.tags.indoor === 'yes') nearest.tags.indoor = 'yes'
      } else {
        leftoverUnnamed.push(pitch)
      }
    }

    // 4. Cluster remaining unnamed public pitches within 115m into 1 public facility
    const groupedPublic = []
    for (const pitch of leftoverUnnamed) {
      const match = groupedPublic.find(
        (existing) => haversineMeters(existing.lat, existing.lon, pitch.lat, pitch.lon) <= 115,
      )
      if (match) {
        match.courtCount += 1
        match.lat = (match.lat * (match.courtCount - 1) + pitch.lat) / match.courtCount
        match.lon = (match.lon * (match.courtCount - 1) + pitch.lon) / match.courtCount
        if (!match.tags['addr:street'] && pitch.tags['addr:street']) match.tags['addr:street'] = pitch.tags['addr:street']
        if (!match.tags.surface && pitch.tags.surface) match.tags.surface = pitch.tags.surface
      } else {
        groupedPublic.push({ ...pitch })
      }
    }

    for (const group of [...groupedNamed, ...groupedPublic]) {
      const district =
        group.tags['addr:suburb']?.trim() ||
        group.tags['addr:quarter']?.trim() ||
        (city === 'Berlin' ? nearestBerlinDistrict(group.lat, group.lon) : city)
      const access = classifyOsmAccess(group.tags, sport, group.isNamedFacility)
      const name = group.isNamedFacility
        ? group.name
        : fallbackFacilityName(sport, district, group.tags['addr:street']?.trim(), access)
      const address = buildAddress(group.tags, city, district)
      const website = safeHttpsUrl(group.tags.website || group.tags['contact:website'])
      const osmUrl = `https://www.openstreetmap.org/${group.osmId}`
      const tags = deriveTags(group.tags, sport, access)
      const description = defaultDescription(sport, access, group.courtCount, group.tags)

      facilities.push({
        id: `osm-${sport}-${slugify(name)}-${group.osmId.replace('/', '-')}`.slice(0, 72),
        name,
        sports: [sport],
        city,
        district,
        address,
        position: [Number(group.lat.toFixed(6)), Number(group.lon.toFixed(6))],
        access,
        courtCount: group.courtCount,
        description,
        tags,
        source: website || osmUrl,
        ...(website && access !== 'free' ? { booking: { href: website, label: 'Website / Platzinfo' } } : {}),
        osmId: group.osmId,
        verified: false,
      })
    }
  }

  // 5. Merge multi-sport facilities at the exact same complex (within 35m & identical normalized name)
  const mergedOsm = []
  for (const fac of facilities) {
    const norm = normalizeName(fac.name)
    const sameComplex = mergedOsm.find((existing) => {
      if (existing.sports.includes(fac.sports[0])) return false
      const dist = haversineMeters(existing.position[0], existing.position[1], fac.position[0], fac.position[1])
      return dist <= 35 && norm.length >= 4 && normalizeName(existing.name) === norm
    })
    if (sameComplex) {
      sameComplex.sports = [...new Set([...sameComplex.sports, ...fac.sports])]
      sameComplex.courtCount += fac.courtCount
      sameComplex.tags = [...new Set([...sameComplex.tags, ...fac.tags])]
    } else {
      mergedOsm.push(fac)
    }
  }

  // 6. Overlay curated verified venues on top (preserving booking URLs, exact copy & IDs)
  const cityCurated = (curatedVenues || [])
    .filter((v) => v.city === city)
    .map((v) => ({
      ...v,
      courtCount: 1,
      verified: true,
    }))

  const finalVenues = [...cityCurated]
  for (const osmVenue of mergedOsm) {
    const osmNorm = normalizeName(osmVenue.name)
    const matchedCurated = finalVenues.find((curated) => {
      if (!curated.verified) return false
      const sharesSport = curated.sports.some((s) => osmVenue.sports.includes(s))
      if (!sharesSport) return false
      const dist = haversineMeters(curated.position[0], curated.position[1], osmVenue.position[0], osmVenue.position[1])
      if (dist <= 135) return true
      if (osmNorm.length >= 5 && normalizeName(curated.name) === osmNorm && dist <= 500) return true
      return false
    })
    if (matchedCurated) {
      matchedCurated.courtCount = Math.max(matchedCurated.courtCount || 1, osmVenue.courtCount || 1)
      if (!matchedCurated.osmId && osmVenue.osmId) matchedCurated.osmId = osmVenue.osmId
    } else {
      finalVenues.push(osmVenue)
    }
  }

  // Deterministic ordering: verified first, then courtCount desc, then name asc
  finalVenues.sort((a, b) => {
    if (Boolean(a.verified) !== Boolean(b.verified)) return a.verified ? -1 : 1
    if ((b.courtCount || 1) !== (a.courtCount || 1)) return (b.courtCount || 1) - (a.courtCount || 1)
    return a.name.localeCompare(b.name, 'de')
  })

  return {
    schemaVersion: 1,
    region: city,
    source: 'OpenStreetMap (ODbL) + Sporty Verifizierte Orte',
    updatedAt: nowIso,
    count: finalVenues.length,
    venues: finalVenues,
  }
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
]

async function fetchOverpass(query) {
  let lastError = null
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'SportyVenueImporter/1.0 (+https://sporty-app.de)',
        },
        body: 'data=' + encodeURIComponent(query),
        signal: AbortSignal.timeout(65000),
      })
      if (!response.ok) {
        lastError = new Error(`${endpoint} returned HTTP ${response.status}`)
        continue
      }
      return await response.json()
    } catch (err) {
      lastError = err
    }
  }
  throw lastError || new Error('All Overpass API endpoints failed')
}

async function main() {
  const args = process.argv.slice(2)
  const regionArg = args.find((a) => a.startsWith('--region='))?.split('=')[1] || 'berlin'
  const outArg = args.find((a) => a.startsWith('--out='))?.split('=')[1] || `shared/venues-${regionArg}-full.json`
  const dryRun = args.includes('--dry-run')

  const regionConfig = REGIONS[regionArg]
  if (!regionConfig) {
    console.error(`Unknown region "${regionArg}". Supported: ${Object.keys(REGIONS).join(', ')}`)
    process.exit(1)
  }

  const curated = JSON.parse(readFileSync(path.join(ROOT, 'shared/venues.json'), 'utf8'))
  const query = buildOverpassQuery(regionConfig.bbox)

  console.log(`Fetching OpenStreetMap sports venues for ${regionConfig.city}...`)
  const payload = await fetchOverpass(query)
  const rawElements = payload.elements || []
  const result = mergeAndClusterOsmElements(rawElements, curated, regionConfig)

  const countsBySport = {}
  const countsByAccess = {}
  for (const v of result.venues) {
    countsByAccess[v.access] = (countsByAccess[v.access] || 0) + 1
    for (const s of v.sports) countsBySport[s] = (countsBySport[s] || 0) + 1
  }

  console.log(`Raw OSM elements: ${rawElements.length}`)
  console.log(`Deduplicated ${regionConfig.city} venues: ${result.count}`)
  console.log('By sport:', countsBySport)
  console.log('By access:', countsByAccess)

  if (!dryRun) {
    const outPath = path.resolve(ROOT, outArg)
    writeFileSync(outPath, JSON.stringify(result) + '\n', 'utf8')
    console.log(`Wrote ${outPath} (${(Buffer.byteLength(JSON.stringify(result)) / 1024).toFixed(1)} KB)`)
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
