import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createWorker } from '../server/index.js'

const venues = JSON.parse(readFileSync(new URL('../../shared/venues.json', import.meta.url), 'utf8'))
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
