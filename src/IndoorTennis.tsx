import { useEffect, useState } from 'react'
import { CalendarDays, ExternalLink, MapPin } from 'lucide-react'
import { berlinCourtRental, berlinIndoorLessons, findIndoorLessons, type LessonFilters } from './indoorTennisData'
import './indoorTennis.css'

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const checkedFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' })
const statusText = {
  available: 'Zuletzt frei gemeldet', full: 'Zuletzt ausgebucht', waitlist: 'Warteliste',
  inquiry: 'Auf Anfrage', unverified: 'Verfügbarkeit nicht aktuell bestätigt',
}
type Result = ReturnType<typeof findIndoorLessons>[number]

function LessonCard({ result }: { result: Result }) {
  const { lesson, status, reasons } = result
  const price = lesson.price.kind === 'session'
    ? `${euro.format(lesson.price.guest)} pro Gast · inkl. Halle`
    : lesson.price.kind === 'course'
      ? `${euro.format(lesson.price.guest)} extern · ${euro.format(lesson.price.student)} für Studierende kooperierender Hochschulen (gesamter Kurs)`
      : `${euro.format(lesson.price.group)} pro Gruppe (1–4) zzgl. Hallenmiete · Gesamtpreis offen`
  return <article className="spx-lesson-card" data-match={result.isMatch}>
    <p className="spx-lesson-provider">{lesson.provider}</p>
    <h4>{lesson.title}</h4>
    <span className="spx-lesson-status" data-status={status}>{statusText[status]}</span>
    <dl>
      <div><dt>Termin</dt><dd>{lesson.schedule}</dd></div>
      <div><dt>Ort</dt><dd>{lesson.venue}</dd></div>
      <div><dt>Niveau</dt><dd>{lesson.requirement}</dd></div>
      <div><dt>Preis</dt><dd>{price}</dd></div>
    </dl>
    {reasons.length > 0 && <p className="spx-lesson-muted">{reasons.join(' · ')}</p>}
    <a className="spx-compact" href={lesson.href} target="_blank" rel="noopener noreferrer">
      {lesson.price.kind === 'course' ? 'Kurs beim Anbieter' : status === 'inquiry' ? 'Tarife und Anfrage' : 'Termin beim Anbieter prüfen'} <ExternalLink size={14} aria-hidden="true" />
    </a>
    <p className="spx-lesson-muted">Geprüft: {checkedFormat.format(new Date(lesson.checkedAt))} Uhr</p>
  </article>
}

export function IndoorTennis({ onCourts }: { onCourts: () => void }) {
  const [filters, setFilters] = useState<LessonFilters>({ level: 'all', days: 14, budget: null })
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    const timer = window.setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])

  const results = findIndoorLessons(berlinIndoorLessons, filters, now)
  const matches = results.filter(result => result.isMatch)
  const other = results.filter(result => !result.isMatch)
  return <section className="spx-lessons" aria-label="Berliner Hallentraining">
    <div className="spx-section-heading"><h2>Hallentraining finden</h2></div>
    <p className="spx-lesson-muted"><MapPin size={15} aria-hidden="true" /> Berlin · Tennis mit Trainer für Erwachsene</p>
    <div className="spx-court-filters spx-lesson-filters" role="group" aria-label="Trainingsfilter">
      <label className="spx-filter-field">
        <span>Zeitraum</span>
        <select value={filters.days} onChange={event => setFilters({ ...filters, days: Number(event.target.value) })}>
          <option value={7}>Nächste 7 Tage</option><option value={14}>Nächste 14 Tage</option><option value={30}>Nächste 30 Tage</option>
        </select>
      </label>
      <label className="spx-filter-field">
        <span>Spielniveau</span>
        <select value={filters.level} onChange={event => setFilters({ ...filters, level: event.target.value as LessonFilters['level'] })}>
          <option value="all">Alle Niveaus</option><option value="starter">Wenig oder keine Erfahrung</option><option value="rally">Kurze Ballwechsel möglich</option>
        </select>
      </label>
      <label className="spx-filter-field">
        <span>Budget pro Gast</span>
        <select value={filters.budget ?? ''} onChange={event => setFilters({ ...filters, budget: event.target.value ? Number(event.target.value) : null })}>
          <option value="">Kein Limit</option><option value="25">Bis 25 €</option><option value="50">Bis 50 €</option>
        </select>
      </label>
    </div>
    <p className="spx-lesson-muted">Kleine, manuell geprüfte Auswahl. Keine Live-Verfügbarkeit. Anmeldung und Zahlung laufen beim Anbieter.</p>
    <h3 className="spx-lesson-heading">Passende Einzeltermine</h3>
    <div role="status" className={matches.length ? 'spx-lesson-muted' : 'spx-empty'}>
      {matches.length
        ? `${matches.length} ${matches.length === 1 ? 'passender Termin' : 'passende Termine'} laut letzter Prüfung.`
        : <><CalendarDays size={20} aria-hidden="true" /> In dieser Auswahl ist kein passender freier Termin bestätigt.</>}
    </div>
    {matches.map(result => <LessonCard key={result.lesson.id} result={result} />)}
    {other.length > 0 && <details className="spx-lesson-alternatives" open>
      <summary>Weitere Angebote, die nicht als Treffer zählen</summary>
      {other.map(result => <LessonCard key={result.lesson.id} result={result} />)}
    </details>}
    <aside className="spx-lesson-alternatives">
      <h3>Nur einen Platz mieten?</h3>
      <p className="spx-lesson-muted">{berlinCourtRental.provider} · {berlinCourtRental.venue}. Hallenbuchung ohne Trainer.</p>
      <div className="spx-lesson-links">
        <a className="spx-compact" href={berlinCourtRental.href} target="_blank" rel="noopener noreferrer">SCC-Hallenbuchung <ExternalLink size={14} aria-hidden="true" /></a>
        <button className="spx-compact" type="button" onClick={onCourts}>Weitere Tennisplätze</button>
      </div>
    </aside>
  </section>
}
