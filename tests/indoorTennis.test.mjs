import assert from 'node:assert/strict'
import { test } from 'node:test'
import { berlinCourtRental, berlinIndoorLessons, findIndoorLessons } from '../src/indoorTennisData.ts'

const checked = Date.parse('2026-12-03T20:30:00Z')
const search = (overrides = {}, now = checked, data = berlinIndoorLessons) =>
  findIndoorLessons(data, { level: 'all', days: 14, budget: null, ...overrides }, now)
const matches = rows => rows.filter(row => row.isMatch).map(row => row.lesson.id)

test('a recently verified, in-budget coaching session is a hit', () => {
  assert.deepEqual(matches(search({ level: 'starter', budget: 25 })), ['treptower-dec-12'])
})

test('the Berlin rally player has no verified hit in 7 days for 25 euros', () => {
  const rows = search({ level: 'rally', days: 7, budget: 25 })
  assert.deepEqual(matches(rows), [])
  assert.equal(rows.find(row => row.lesson.id === 'treptower-dec-04').status, 'full')
  assert.ok(rows.find(row => row.lesson.id === 'treptower-dec-12').reasons.includes('Anderes Spielniveau'))
})

test('an otherwise eligible session above budget is not a hit', () => {
  const rows = search({ level: 'starter', budget: 20 })
  assert.deepEqual(matches(rows), [])
  assert.ok(rows.find(row => row.lesson.id === 'treptower-dec-12').reasons.includes('Über deinem Budget'))
})

test('an otherwise eligible session beyond the selected period is not a hit', () => {
  const rows = search({ level: 'starter', days: 7, budget: 25 })
  assert.deepEqual(matches(rows), [])
  assert.ok(rows.find(row => row.lesson.id === 'treptower-dec-12').reasons.includes('Außerhalb des gewählten Zeitraums'))
})

test('semester waitlist and quotes with unknown guest totals never look bookable', () => {
  const rows = search({ budget: 25 })
  const course = rows.find(row => row.lesson.id.startsWith('tu-'))
  const inquiry = rows.find(row => row.lesson.id.startsWith('netzroller'))
  assert.equal(course.status, 'waitlist')
  assert.equal(course.lesson.price.guest, 103)
  assert.ok(course.reasons.includes('Kein einzeln buchbarer Termin'))
  assert.equal(inquiry.status, 'inquiry')
  assert.ok(inquiry.reasons.includes('Gesamtpreis pro Gast offen'))
  assert.ok(!course.isMatch && !inquiry.isMatch)
})

test('court rental is separate from lessons', () => {
  assert.ok(berlinCourtRental.href.includes('tennishalle-online-buchen'))
  assert.ok(!search().some(row => row.lesson.provider === berlinCourtRental.provider))
})

test('old and future-dated snapshots cannot claim a current match', () => {
  const after24Hours = search({}, Date.parse('2026-12-04T20:12:00Z'))
  assert.equal(after24Hours.find(row => row.lesson.id === 'treptower-dec-12').status, 'unverified')
  assert.deepEqual(matches(after24Hours), [])
  assert.deepEqual(matches(search({}, checked - 60 * 60 * 1000)), [])
})

test('started sessions and ended courses disappear', () => {
  const rows = search({}, Date.parse('2027-01-08T00:00:00Z'))
  assert.deepEqual(rows.map(row => row.lesson.id), ['netzroller-saisonflex'])
})
