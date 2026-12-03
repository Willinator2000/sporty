export type LessonLevel = 'starter' | 'rally'
type Availability = 'available' | 'full' | 'waitlist' | 'inquiry'
type LessonPrice =
  | { kind: 'session'; guest: number }
  | { kind: 'course'; guest: number; student: number }
  | { kind: 'group'; group: number }

export type IndoorLesson = {
  id: string
  provider: string
  title: string
  venue: string
  level?: LessonLevel
  requirement: string
  schedule: string
  startsAt?: string
  endsAt?: string
  price: LessonPrice
  availability: Availability
  checkedAt: string
  href: string
}

const checkedAt = '2026-12-03T20:12:00Z'
const treptowerBooking = 'https://treptower-teufel.ebusy.de/event-module/3?currentEventPlan=4&eventView=all'
const tuCourse = 'https://www.tu-sport.de/sportprogramm/kurse/?cHash=2e19281bf0e06380422a0bae7153bfe9&tx_dwzeh_courses%5Baction%5D=show&tx_dwzeh_courses%5BsportsDescription%5D=205'

const treptower = {
  provider: 'Treptower Teufel TC',
  price: { kind: 'session', guest: 24 } as const,
  checkedAt,
  // Participation-flow links expire. Link to the official training calendar, not court rental.
  href: treptowerBooking,
}

export const berlinIndoorLessons: readonly IndoorLesson[] = [
  {
    ...treptower, id: 'treptower-dec-04', title: 'Gruppentraining · Level 2',
    venue: '3-Feld-Halle, Platz 12 · Plänterwald',
    level: 'rally', requirement: 'Du kannst kurze Ballwechsel halten.',
    schedule: 'Fr, 4. Dez. 2026 · 15:00–16:00',
    startsAt: '2026-12-04T15:00:00+01:00', availability: 'full',
  },
  {
    ...treptower, id: 'treptower-dec-12', title: 'Gruppentraining · Level 1',
    venue: '3-Feld-Halle, Platz 12 oder 13 · Plänterwald',
    level: 'starter', requirement: 'Für Erwachsene mit wenig oder keiner Spielerfahrung.',
    schedule: 'Sa, 12. Dez. 2026 · 13:00–14:00',
    startsAt: '2026-12-12T13:00:00+01:00', availability: 'available',
  },
  {
    id: 'tu-tennis-level-2-thursday', provider: 'TU-Hochschulsport',
    title: 'Semesterkurs · Level 2', venue: 'TU-Sportzentrum Waldschulallee, Tennishalle Feld 1',
    level: 'rally', requirement: 'Vorhand und Rückhand beherrschen. Keine einzelne Probestunde.',
    schedule: 'Do, 16:30–18:00 · 22. Okt. 2026 bis 7. Jan. 2027',
    endsAt: '2027-01-07T18:00:00+01:00',
    price: { kind: 'course', guest: 103, student: 69 },
    availability: 'waitlist', checkedAt, href: tuCourse,
  },
  {
    id: 'netzroller-saisonflex', provider: 'Tennisschule Netzroller',
    title: 'Einzeltermin SaisonFlex', venue: 'FVT, Alt-Mariendorf',
    requirement: 'Niveau, Hallenzeit und Teilnehmerzahl telefonisch klären.',
    schedule: '60 Min. · Termin nach Absprache',
    price: { kind: 'group', group: 90 },
    availability: 'inquiry', checkedAt, href: 'https://www.tennisschule-netzroller.de/tarife.html',
  },
]

export const berlinCourtRental = {
  provider: 'Tennis-Club SCC',
  venue: 'Waldschulallee 45 · Charlottenburg',
  href: 'https://www.tcsccberlin.de/tennishalle-online-buchen.html',
}

export type LessonFilters = { level: LessonLevel | 'all'; days: number; budget: number | null }
type DisplayStatus = Availability | 'unverified'
const hour = 60 * 60 * 1000

export function findIndoorLessons(lessons: readonly IndoorLesson[], filters: LessonFilters, now: number) {
  const cutoff = now + filters.days * 24 * hour
  return lessons.flatMap(lesson => {
    const start = lesson.startsAt ? Date.parse(lesson.startsAt) : null
    if ((start !== null && start <= now) || (lesson.endsAt && Date.parse(lesson.endsAt) <= now)) return []
    const checked = Date.parse(lesson.checkedAt)
    const ttl = lesson.availability === 'waitlist' ? 72 : 24
    const fresh = checked <= now && now - checked < ttl * hour
    const status: DisplayStatus = lesson.availability === 'inquiry' || fresh ? lesson.availability : 'unverified'
    const reasons: string[] = []
    if (filters.level !== 'all' && lesson.level !== filters.level) {
      reasons.push(lesson.level ? 'Anderes Spielniveau' : 'Spielniveau nicht bestätigt')
    }
    if (start === null) reasons.push(lesson.price.kind === 'course' ? 'Kein einzeln buchbarer Termin' : 'Noch kein bestätigter Termin')
    else if (start > cutoff) reasons.push('Außerhalb des gewählten Zeitraums')
    if (filters.budget !== null) {
      if (lesson.price.kind === 'group') reasons.push('Gesamtpreis pro Gast offen')
      else if (lesson.price.kind === 'session' && lesson.price.guest > filters.budget) reasons.push('Über deinem Budget')
    }
    return [{ lesson, status, reasons, isMatch: status === 'available' && reasons.length === 0 }]
  }).sort((a, b) => (a.lesson.startsAt ?? 'z').localeCompare(b.lesson.startsAt ?? 'z'))
}
