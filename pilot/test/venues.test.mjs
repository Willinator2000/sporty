import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { handleApi } from '../server/api.js'
import { createWorker } from '../server/index.js'
import { mergeAndClusterOsmElements } from '../../scripts/import-osm-venues.mjs'
import { clusterCellSizeForZoom, computeSafePanOffset } from '../../src/mapClustering.ts'

const venues = JSON.parse(readFileSync(new URL('../../shared/venues.json', import.meta.url), 'utf8'))
const fullBerlin = JSON.parse(readFileSync(new URL('../../shared/venues-berlin-full.json', import.meta.url), 'utf8'))
const DRIZZLE_JOURNAL = JSON.parse(readFileSync(new URL('../../drizzle/meta/_journal.json', import.meta.url), 'utf8'))
const coreSports = ['tennis', 'bjj', 'fussball', 'laufen', 'basketball']
const validAccess = new Set(['free', 'club', 'bookable'])

test('shared/venues.json covers all 5 core sports in Berlin with valid schema, coordinates, and HTTPS links', () => {
  assert.ok(Array.isArray(venues), 'venues catalog must be an array')
  assert.ok(venues.length >= 30, `expected at least 30 venues, got ${venues.length}`)

  const ids = new Set()
  const berlinBySport = new Map(coreSports.map((sport) => [sport, []]))

  for (const venue of venues) {
    assert.equal(typeof venue.id, 'string')
    assert.ok(venue.id.length > 0, 'venue id must be non-empty')
    assert.equal(ids.has(venue.id), false, `duplicate venue id: ${venue.id}`)
    ids.add(venue.id)

    assert.equal(typeof venue.name, 'string')
    assert.ok(venue.name.trim().length > 0, `empty name for ${venue.id}`)
    assert.equal(typeof venue.city, 'string')
    assert.equal(typeof venue.district, 'string')
    assert.ok(venue.district.trim().length > 0, `empty district for ${venue.id}`)
    assert.equal(typeof venue.address, 'string')
    assert.ok(venue.address.trim().length > 0, `empty address for ${venue.id}`)
    assert.equal(typeof venue.description, 'string')
    assert.ok(venue.description.trim().length > 0, `empty description for ${venue.id}`)

    assert.ok(Array.isArray(venue.sports) && venue.sports.length > 0, `sports missing for ${venue.id}`)
    assert.ok(validAccess.has(venue.access), `invalid access "${venue.access}" for ${venue.id}`)
    assert.ok(Array.isArray(venue.tags), `tags must be an array for ${venue.id}`)

    assert.ok(Array.isArray(venue.position) && venue.position.length === 2, `invalid position for ${venue.id}`)
    const [lat, lng] = venue.position
    assert.ok(Number.isFinite(lat) && Number.isFinite(lng), `non-finite coordinates for ${venue.id}`)
    if (venue.city === 'Berlin') {
      assert.ok(lat >= 52.34 && lat <= 52.67, `Berlin latitude out of bounds for ${venue.id}: ${lat}`)
      assert.ok(lng >= 13.09 && lng <= 13.76, `Berlin longitude out of bounds for ${venue.id}: ${lng}`)
      for (const sport of venue.sports) {
        if (berlinBySport.has(sport)) berlinBySport.get(sport).push(venue)
      }
    }

    const sourceUrl = new URL(venue.source)
    assert.equal(sourceUrl.protocol, 'https:', `source URL must be https for ${venue.id}: ${venue.source}`)

    if (venue.booking !== undefined) {
      assert.equal(typeof venue.booking.label, 'string')
      assert.ok(venue.booking.label.trim().length > 0, `empty booking label for ${venue.id}`)
      const bookingUrl = new URL(venue.booking.href)
      assert.equal(bookingUrl.protocol, 'https:', `booking URL must be https for ${venue.id}: ${venue.booking.href}`)
    }
  }

  for (const sport of coreSports) {
    const entries = berlinBySport.get(sport)
    assert.ok(entries.length >= 5, `expected multiple Berlin venues (>=5) for ${sport}, got ${entries.length}`)
  }

  // Tennis should provide free, club, and bookable options in Berlin
  const tennisAccess = new Set(berlinBySport.get('tennis').map((venue) => venue.access))
  assert.ok(tennisAccess.has('free') && tennisAccess.has('club') && tennisAccess.has('bookable'))
})

test('shared/venues.json includes required Berlin landmarks and clubs across all 5 core sports', () => {
  const byId = new Map(venues.map((venue) => [venue.id, venue]))
  const requiredIds = [
    // Tennis
    'lttc-rot-weiss',
    'tc-blau-weiss',
    'tc-scc-berlin',
    'bttc-gruen-weiss',
    'tc-tiergarten',
    'preussenpark-tennis',
    'spok-tennis',
    // BJJ
    'hilti-bjj',
    'fenriz',
    'spitfire',
    'ringside-gym',
    'bjj-akademie',
    'bjj-dojo',
    'fightzone',
    // Fußball
    'tempelhofer-feld',
    'goerlitzer-park-bolzplatz',
    'mauerpark-bolzplatz',
    'volkspark-friedrichshain-sport',
    'sportpark-preussen',
    'soccerworld-berlin',
    'fc-internationale',
    'hertha-olympiapark',
    'union-wuhlheide',
    // Laufen
    'grosser-tiergarten',
    'jahn-sportpark-laufbahn',
    'mommsenstadion',
    'schlachtensee',
    'treptower-park',
    // Basketball
    'boxhagener-platz',
    'mauerpark-basketball',
    'monbijoupark-basketball',
    'gleisdreieck-basketball',
    'volkspark-friedrichshain-basketball',
    'schillerpark-basketball',
    'alba-berlin-jugend',
  ]

  for (const id of requiredIds) {
    assert.ok(byId.has(id), `missing required Berlin venue id: ${id}`)
  }
})

test('pilot/server/index.js CSP permits OpenStreetMap map tiles in img-src without CartoDB API-key tiles', async () => {
  const html = '<!doctype html><html><body>ok</body></html>'
  const asset = { type: 'text/html', size: html.length, body: btoa(html) }
  const worker = createWorker({
    '/index.html': asset,
    '/community/index.html': asset,
  })
  const origin = 'https://sporty.test'
  for (const path of ['/mitspielen', '/']) {
    const response = await worker.fetch(new Request(origin + path), {})
    const csp = response.headers.get('Content-Security-Policy') || ''
    const imgSrc = csp.split(';').map((part) => part.trim()).find((part) => part.startsWith('img-src ')) || ''
    assert.ok(imgSrc.includes('https://tile.openstreetmap.org'), `CSP img-src missing OSM on ${path}: ${imgSrc}`)
    assert.equal(imgSrc.includes('cartocdn.com'), false, `CSP img-src should not include API-key-gated CartoDB on ${path}: ${imgSrc}`)
  }
  const mapSource = readFileSync(new URL('../../src/SportMap.tsx', import.meta.url), 'utf8')
  assert.equal(mapSource.includes('cartocdn.com'), false, 'SportMap.tsx must not use API-key-gated CartoDB tiles')
  assert.ok(mapSource.includes('https://tile.openstreetmap.org/{z}/{x}/{y}.png'), 'SportMap.tsx must use keyless OSM tiles')
})

test('shared/venues-berlin-full.json provides comprehensive Berlin coverage across all 5 core sports and preserves curated venues', () => {
  assert.equal(fullBerlin.schemaVersion, 1)
  assert.equal(fullBerlin.region, 'Berlin')
  assert.ok(Array.isArray(fullBerlin.venues))
  assert.ok(fullBerlin.venues.length >= 1500, `expected >= 1500 Berlin venues, got ${fullBerlin.venues.length}`)

  const ids = new Set()
  const bySport = new Map(coreSports.map((s) => [s, 0]))
  for (const v of fullBerlin.venues) {
    assert.equal(ids.has(v.id), false, `duplicate id in full catalog: ${v.id}`)
    ids.add(v.id)
    assert.ok(v.name.trim().length > 0)
    assert.ok(validAccess.has(v.access), `invalid access on ${v.id}`)
    assert.ok(Number.isFinite(v.position[0]) && Number.isFinite(v.position[1]))
    assert.ok(v.position[0] >= 52.33 && v.position[0] <= 52.68, `lat out of bounds on ${v.id}`)
    assert.ok(v.position[1] >= 13.08 && v.position[1] <= 13.77, `lon out of bounds on ${v.id}`)
    for (const s of v.sports) {
      if (bySport.has(s)) bySport.set(s, bySport.get(s) + 1)
    }
  }

  assert.ok(bySport.get('tennis') >= 180, `expected >= 180 Berlin tennis venues, got ${bySport.get('tennis')}`)
  assert.ok(bySport.get('fussball') >= 800, `expected >= 800 Berlin soccer venues, got ${bySport.get('fussball')}`)
  assert.ok(bySport.get('basketball') >= 400, `expected >= 400 Berlin basketball venues, got ${bySport.get('basketball')}`)
  assert.ok(bySport.get('laufen') >= 350, `expected >= 350 Berlin running venues, got ${bySport.get('laufen')}`)
  assert.ok(bySport.get('bjj') >= 10, `expected >= 10 Berlin BJJ venues, got ${bySport.get('bjj')}`)

  // Every curated Berlin venue from shared/venues.json must be preserved
  for (const curated of venues.filter((v) => v.city === 'Berlin')) {
    assert.ok(ids.has(curated.id), `missing curated Berlin venue in full catalog: ${curated.id}`)
  }
})

test('GET /api/venues supports sport, access, search, bbox, pagination, direct id lookup, and D1 pilot_venues overrides', async (t) => {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  sqlite.exec('PRAGMA foreign_keys = ON')
  for (const entry of DRIZZLE_JOURNAL.entries) {
    sqlite.exec(readFileSync(new URL(`../../drizzle/${entry.tag}.sql`, import.meta.url), 'utf8'))
  }
  const DB = {
    prepare(sql) {
      return {
        bind(...args) {
          const query = sqlite.prepare(sql)
          return {
            async all() { return { results: query.all(...args) } },
            async first() { return query.get(...args) ?? null },
            async run() { return { meta: query.run(...args) } },
          }
        },
      }
    },
  }
  const env = { DB }

  // 1. Tennis venues in Berlin
  const tennisRes = await handleApi(new Request('https://sporty.test/api/venues?city=Berlin&sport=tennis&limit=25'), env)
  assert.equal(tennisRes.status, 200)
  const tennisData = await tennisRes.json()
  assert.ok(tennisData.total >= 180, `expected >= 180 tennis venues, got ${tennisData.total}`)
  assert.equal(tennisData.returned, 25)
  assert.equal(tennisData.hasMore, true)
  assert.ok(tennisData.venues.every((v) => v.sports.includes('tennis')))

  // 2. Search + BBox filter
  const bboxRes = await handleApi(
    new Request('https://sporty.test/api/venues?city=Berlin&sport=tennis&bbox=52.47,13.24,52.50,13.30'),
    env,
  )
  assert.equal(bboxRes.status, 200)
  const bboxData = await bboxRes.json()
  assert.ok(bboxData.total >= 1)
  for (const v of bboxData.venues) {
    assert.ok(v.position[0] >= 52.47 && v.position[0] <= 52.50)
    assert.ok(v.position[1] >= 13.24 && v.position[1] <= 13.30)
  }

  // 3. Direct lookup by ID
  const directRes = await handleApi(new Request('https://sporty.test/api/venues/lttc-rot-weiss'), env)
  assert.equal(directRes.status, 200)
  const directData = await directRes.json()
  assert.equal(directData.venue.id, 'lttc-rot-weiss')

  const missingRes = await handleApi(new Request('https://sporty.test/api/venues/does-not-exist-999'), env)
  assert.equal(missingRes.status, 404)

  // 4. Invalid bbox/sport returns 400
  const badBbox = await handleApi(new Request('https://sporty.test/api/venues?bbox=bad'), env)
  assert.equal(badBbox.status, 400)
  const badSport = await handleApi(new Request('https://sporty.test/api/venues?sport=curling'), env)
  assert.equal(badSport.status, 400)

  // 5. D1 pilot_venues row merges cleanly (supports Germany-wide expansion in D1!)
  sqlite.prepare(`INSERT INTO pilot_venues
    (id, name, sports_json, primary_sport, city, district, address, lat, lon, access, court_count, description, tags_json, source_url, verified, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(
      'hh-alster-tc', 'Alster Tennis Club', '["tennis"]', 'tennis', 'Hamburg', 'Harvestehude',
      'Rothenbaumchaussee 1, 20148 Hamburg', 53.575, 9.988, 'club', 6,
      '6 Sandplätze in Hamburg.', '["Draußen"]', 'https://example.org/alster', 1, '2026-12-11T12:00:00Z',
    )
  const hhRes = await handleApi(new Request('https://sporty.test/api/venues?city=Hamburg&sport=tennis'), env)
  assert.equal(hhRes.status, 200)
  const hhData = await hhRes.json()
  assert.equal(hhData.total, 1)
  assert.equal(hhData.venues[0].id, 'hh-alster-tc')
  assert.equal(hhData.venues[0].courtCount, 6)
})

test('import-osm-venues clusters adjacent pitches into single venue with courtCount and preserves curated booking links', () => {
  const rawElements = [
    { type: 'way', id: 101, center: { lat: 52.4836, lon: 13.2755 }, tags: { leisure: 'pitch', sport: 'tennis', surface: 'clay' } },
    { type: 'way', id: 102, center: { lat: 52.4837, lon: 13.2756 }, tags: { leisure: 'pitch', sport: 'tennis', surface: 'clay' } },
    { type: 'way', id: 103, center: { lat: 52.4838, lon: 13.2757 }, tags: { leisure: 'pitch', sport: 'tennis', surface: 'clay' } },
    { type: 'node', id: 201, lat: 52.5158, lon: 13.4543, tags: { leisure: 'pitch', sport: 'basketball', access: 'yes' } },
    { type: 'node', id: 202, lat: 52.5159, lon: 13.4544, tags: { leisure: 'pitch', sport: 'basketball', access: 'yes' } },
    // Pure karate dojo should NOT pollute BJJ
    { type: 'node', id: 301, lat: 52.5200, lon: 13.4000, tags: { amenity: 'dojo', sport: 'karate', name: 'Shotokan Karate Dojo' } },
  ]
  const curated = [
    {
      id: 'lttc-rot-weiss',
      name: 'LTTC Rot-Weiß',
      sports: ['tennis'],
      city: 'Berlin',
      district: 'Grunewald',
      address: 'Gottfried-von-Cramm-Weg 47, 14193 Berlin',
      position: [52.4836, 13.2755],
      access: 'club',
      description: 'Traditionsclub.',
      tags: ['Draußen'],
      source: 'https://www.rot-weiss-berlin.de/',
      booking: { href: 'https://www.rot-weiss-berlin.de/buchung', label: 'Platzbuchung' },
    },
  ]
  const merged = mergeAndClusterOsmElements(rawElements, curated, { city: 'Berlin' })
  const tennis = merged.venues.filter((v) => v.sports.includes('tennis'))
  const bball = merged.venues.filter((v) => v.sports.includes('basketball'))
  const bjj = merged.venues.filter((v) => v.sports.includes('bjj'))

  assert.equal(tennis.length, 1, '3 adjacent tennis courts near curated club must collapse into 1 club')
  assert.equal(tennis[0].id, 'lttc-rot-weiss')
  assert.equal(tennis[0].courtCount, 3)
  assert.equal(tennis[0].booking.href, 'https://www.rot-weiss-berlin.de/buchung')
  assert.equal(bball.length, 1, '2 adjacent public basketball hoops must collapse into 1 Freiplatz')
  assert.equal(bball[0].courtCount, 2)
  assert.equal(bball[0].access, 'free')
  assert.equal(bjj.length, 0, 'pure karate dojo must not be imported as BJJ')
})

test('mapClustering: zoom-based cluster cell size tightens by zoom and disaggregates at zoom >= 15, while safe pan stays 0 when pin is clear', () => {
  assert.equal(clusterCellSizeForZoom(9), 76)
  assert.equal(clusterCellSizeForZoom(10), 76)
  assert.equal(clusterCellSizeForZoom(11), 58)
  assert.equal(clusterCellSizeForZoom(12), 58)
  assert.equal(clusterCellSizeForZoom(13), 42)
  assert.equal(clusterCellSizeForZoom(14), 42)
  assert.equal(clusterCellSizeForZoom(15), null)
  assert.equal(clusterCellSizeForZoom(17), null)

  // Pin already in upper-center above detail card => zero camera jump
  assert.deepEqual(computeSafePanOffset({ x: 180, y: 140 }, { width: 390, height: 480 }), [0, 0])

  // Pin near bottom (covered by 2-row detail card ~225px tall) => gentle pan reveals pin cleanly above card
  const [dx, dy] = computeSafePanOffset({ x: 180, y: 420 }, { width: 390, height: 480 })
  assert.equal(dx, 0)
  assert.ok(dy >= 200, `expected dy >= 200 to clear a 225px detail card plus pin radius, got ${dy}`)

  // SportMap enables scrollWheelZoom for mouse/trackpad zooming
  const mapSource = readFileSync(new URL('../../src/SportMap.tsx', import.meta.url), 'utf8')
  assert.match(mapSource, /scrollWheelZoom:\s*true/, 'SportMap.tsx must enable scrollWheelZoom for mouse and trackpad')
})
