import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Activity, CalendarDays, CalendarPlus, Check, ChevronLeft, ChevronRight, Clock3, Pencil, Plus, Trash2, X } from 'lucide-react'
import { getSportPresentation } from './sportPersonalization'
import './training.css'

type TrainingSport = { id: string; label: string; category?: string }
type TrainingType = 'training' | 'match' | 'competition' | 'movement' | 'recovery'
type TrainingStatus = 'planned' | 'done'
type TrainingEntry = {
  id: string
  sport: string
  sportLabel: string
  type: TrainingType
  title: string
  date: string
  time: string
  duration: number
  status: TrainingStatus
  notes?: string
  format?: string
  technique?: string
  score?: string
  rounds?: number
  steps?: number
  distance?: number
  heartRate?: number
  sample?: boolean
}
type EditorMode = 'plan' | 'log' | 'edit' | 'complete'
type Editor = { mode: EditorMode; entry: TrainingEntry }

const storageKey = 'sporty.training.v1'
const typeNames: Record<TrainingType, string> = {
  training: 'Training',
  match: 'Spiel / Sparring',
  competition: 'Wettkampf',
  movement: 'Bewegung',
  recovery: 'Regeneration',
}

const dayNames = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const longDate = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
const shortDate = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' })
const num = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 })

function atDay(date: string) {
  return new Date(`${date}T12:00:00`)
}

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function shiftDay(date: string, days: number) {
  const shifted = atDay(date)
  shifted.setDate(shifted.getDate() + days)
  return dateKey(shifted)
}

function monday(date: string) {
  return shiftDay(date, -((atDay(date).getDay() + 6) % 7))
}

function readEntries(): TrainingEntry[] | null {
  try {
    const saved = localStorage.getItem(storageKey)
    const parsed: unknown = saved ? JSON.parse(saved) : null
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function seedEntries(sports: TrainingSport[], currentSport?: string | null): TrainingEntry[] {
  const primary = sports.find(sport => sport.id === currentSport) ?? sports[0]
  if (!primary) return []

  const now = new Date()
  const today = dateKey(now)
  const week = monday(today)
  const yesterday = shiftDay(today, -1)
  const tomorrow = shiftDay(today, 1)
  const past = yesterday < week ? week : yesterday
  const sunday = shiftDay(week, 6)
  const upcoming = tomorrow > sunday ? sunday : tomorrow
  const elapsedHour = String(Math.max(0, now.getHours() - 1)).padStart(2, '0')
  const completedTime = past === today ? `${elapsedHour}:00` : '17:30'
  const secondary = sports.find(sport => sport.id !== primary.id)
  const sample = (sport: TrainingSport, status: TrainingStatus): TrainingEntry => {
    const done = status === 'done'
    const base: TrainingEntry = {
      id: `sample-${sport.id}-${status}`,
      sport: sport.id,
      sportLabel: sport.label,
      type: 'training',
      title: done ? `${sport.label}-Training` : `${sport.label}-Einheit`,
      date: done ? past : upcoming,
      time: done ? completedTime : '18:00',
      duration: done ? 60 : 75,
      status,
      sample: true,
    }

    if (sport.id === 'tennis') {
      return { ...base, title: done ? 'Grundschläge und Aufschlag' : 'Doppeltraining', format: done ? 'Einzel' : 'Doppel', technique: done ? 'Vorhand cross' : 'Volley und Netzspiel' }
    }
    if (sport.id === 'bjj') {
      return { ...base, title: done ? 'Open Mat' : 'Technik und Rollen', format: done ? 'No-Gi' : 'Gi', technique: 'Guard Passing', rounds: done ? 4 : undefined }
    }
    return base
  }

  const primaryEntries = [sample(primary, 'done'), sample(primary, 'planned')]
  return secondary ? [...primaryEntries, { ...sample(secondary, 'planned'), time: '19:30' }] : primaryEntries
}

export function trainingOverview(sports: TrainingSport[]): {
  upcoming: { title: string; date: string; time: string; sport: string } | null
} {
  const ids = new Set(sports.map(sport => sport.id))
  const now = Date.now()
  const upcoming = (readEntries() ?? seedEntries(sports))
    .filter(entry => entry.status === 'planned' && ids.has(entry.sport) && new Date(`${entry.date}T${entry.time}`).getTime() >= now)
    .sort(chronological)[0]
  if (!upcoming) return { upcoming: null }
  const { title, date, time, sport } = upcoming
  return { upcoming: { title, date, time, sport } }
}

function chronological(left: TrainingEntry, right: TrainingEntry) {
  return `${left.date}T${left.time}`.localeCompare(`${right.date}T${right.time}`)
}

function optionalNumber(data: FormData, field: string) {
  const value = String(data.get(field) ?? '').trim()
  return value ? Number(value) : undefined
}

function optionalText(data: FormData, field: string) {
  return String(data.get(field) ?? '').trim() || undefined
}

function EntryEditor({ editor, sports, onSave, onClose }: {
  editor: Editor
  sports: TrainingSport[]
  onSave: (entry: TrainingEntry) => void
  onClose: () => void
}) {
  const { entry, mode } = editor
  const [sport, setSport] = useState(entry.sport)
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const titleField = useRef<HTMLInputElement>(null)
  const dateField = useRef<HTMLInputElement>(null)
  const [titleError, setTitleError] = useState(false)
  const allowedSports = sports.some(item => item.id === entry.sport) ? sports : [
    ...sports,
    { id: entry.sport, label: entry.sportLabel },
  ]
  const titles: Record<EditorMode, string> = {
    plan: 'Einheit planen',
    log: 'Training eintragen',
    edit: entry.status === 'planned' ? 'Einheit verschieben' : 'Einheit bearbeiten',
    complete: 'Einheit abschließen',
  }

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const prior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    if (mode === 'edit' && entry.status === 'planned') dateField.current?.focus()
    return () => {
      element.close()
      document.body.style.overflow = prior
    }
  }, [entry.status, mode])

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const title = optionalText(data, 'title')
    if (!title) {
      setTitleError(true)
      titleField.current?.focus()
      return
    }

    onSave({
      id: entry.id,
      sport,
      sportLabel: allowedSports.find(item => item.id === sport)?.label ?? entry.sportLabel,
      type: String(data.get('type')) as TrainingType,
      title,
      date: String(data.get('date')),
      time: String(data.get('time')),
      duration: Number(data.get('duration')),
      status: mode === 'complete' ? 'done' : entry.status,
      notes: optionalText(data, 'notes'),
      format: optionalText(data, 'format'),
      technique: optionalText(data, 'technique'),
      score: optionalText(data, 'score'),
      rounds: optionalNumber(data, 'rounds'),
      steps: optionalNumber(data, 'steps'),
      distance: optionalNumber(data, 'distance'),
      heartRate: optionalNumber(data, 'heartRate'),
    })
  }

  const sportDetails = sport === entry.sport ? entry : null
  const presentation = getSportPresentation(sport)
  const savedFormat = sportDetails?.format
  const trainingFormats = savedFormat && !presentation.formats.includes(savedFormat)
    ? [savedFormat, ...presentation.formats]
    : presentation.formats
  return <dialog
    ref={dialog}
    className="app-dialog training-dialog"
    aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}
  >
    <div className="dialog-content">
      <header className="dialog-head">
        <h2 id={titleId}>{titles[mode]}</h2>
        <button className="icon-button" type="button" aria-label="Schließen" onClick={onClose}><X size={21} /></button>
      </header>
      <form className="training-form" onSubmit={save}>
        <label className="training-form-wide">
          Titel
          <input
            ref={titleField}
            name="title"
            placeholder={sport === 'tennis' ? 'z. B. Doppeltraining' : sport === 'bjj' ? 'z. B. Open Mat' : `z. B. ${presentation.formats[0]}`}
            defaultValue={entry.title}
            maxLength={100}
            required
            aria-invalid={titleError || undefined}
            onChange={() => setTitleError(false)}
          />
          {titleError && <span role="alert">Gib der Einheit einen Titel.</span>}
        </label>
        <label>
          Sportart
          <select name="sport" value={sport} onChange={event => setSport(event.target.value)} required>
            {allowedSports.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label>
          Art der Einheit
          <select name="type" defaultValue={entry.type}>
            {Object.entries(typeNames).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label>
          Datum
          <input ref={dateField} type="date" name="date" defaultValue={entry.date} min="1900-01-01" max="9999-12-31" required />
        </label>
        <label>
          Uhrzeit
          <input type="time" name="time" defaultValue={entry.time} required />
        </label>
        <label className="training-form-wide">
          Dauer in Minuten
          <input type="number" inputMode="numeric" name="duration" defaultValue={entry.duration} min={1} max={1440} required />
        </label>
        <fieldset key={sport} className="training-form-wide training-form-details">
          <legend>{sport === 'bjj' ? 'BJJ-Details' : `${presentation.label}-Details`}</legend>
          <label>
            {sport === 'tennis' || sport === 'bjj' ? 'Format' : presentation.format}
            <select name="format" defaultValue={savedFormat ?? ''}>
              <option value="">Auswählen</option>
              {trainingFormats.map(format => <option key={format}>{format}</option>)}
            </select>
          </label>
          {sport === 'bjj' ? <label>
            Runden
            <input type="number" inputMode="numeric" name="rounds" min={0} max={100} defaultValue={sportDetails?.rounds} />
          </label> : <label>
            {presentation.result[0]}
            <input name="score" defaultValue={sportDetails?.score} maxLength={60} placeholder={presentation.result[1]} />
          </label>}
          <label className="training-form-wide">
            {sport === 'tennis' ? 'Drills' : presentation.focus[0]}
            <input name="technique" defaultValue={sportDetails?.technique} maxLength={180}
              placeholder={sport === 'tennis' ? 'z. B. Vorhand cross' : presentation.focus[1]} />
          </label>
        </fieldset>
        <label className="training-form-wide">
          Notizen
          <textarea name="notes" rows={2} defaultValue={entry.notes} maxLength={600} />
        </label>
        <details className="training-form-wide training-measurements" open={entry.steps !== undefined || entry.distance !== undefined || entry.heartRate !== undefined || undefined}>
          <summary><Activity size={16} /> Bewegung & Puls <span>manuell</span></summary>
          <div className="training-metric-fields">
            <label>Schritte<input name="steps" type="number" inputMode="numeric" min={0} max={999999} defaultValue={entry.steps} /></label>
            <label>Strecke in km<input name="distance" type="number" inputMode="decimal" min={0} max={1000} step="0.01" defaultValue={entry.distance} /></label>
            <label>Ø Puls in bpm<input name="heartRate" type="number" inputMode="numeric" min={1} max={300} defaultValue={entry.heartRate} /></label>
          </div>
        </details>
        <div className="training-form-wide training-form-actions">
          <button className="btn plain" type="button" onClick={onClose}>Abbrechen</button>
          <button className="btn primary" type="submit">{mode === 'complete' ? 'Als erledigt speichern' : 'Speichern'}</button>
        </div>
      </form>
    </div>
  </dialog>
}

export function Training({ sports, initialSport }: { sports: TrainingSport[]; initialSport?: string | null }) {
  const today = dateKey(new Date())
  const thisWeek = monday(today)
  const [week, setWeek] = useState(thisWeek)
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [sportFilter, setSportFilter] = useState<string | null>(null)
  const [entries, setEntries] = useState(() => readEntries() ?? seedEntries(sports, initialSport))
  const [editor, setEditor] = useState<Editor | null>(null)
  const [deleted, setDeleted] = useState<TrainingEntry | null>(null)
  const [storageError, setStorageError] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const filter = sports.find(sport => sport.id === (sportFilter ?? initialSport))?.id ?? ''
  const days = dayNames.map((_, index) => shiftDay(week, index))
  const endOfWeek = days[6]
  const weekEntries = entries.filter(entry => (!filter || entry.sport === filter) && entry.date >= week && entry.date <= endOfWeek)
  const visibleEntries = weekEntries
    .filter(entry => !selectedDay || entry.date === selectedDay)
    .sort(chronological)
  const planned = weekEntries.filter(entry => entry.status === 'planned').length
  const totalMinutes = weekEntries.reduce((sum, entry) => entry.status === 'done' ? sum + entry.duration : sum, 0)

  useEffect(() => {
    const update = (event: StorageEvent) => {
      if (event.key === storageKey) setEntries(readEntries() ?? [])
    }
    window.addEventListener('storage', update)
    return () => window.removeEventListener('storage', update)
  }, [])

  function changeEntries(update: (current: TrainingEntry[]) => TrainingEntry[]) {
    const persisted = storageError ? null : readEntries()
    const next = update(persisted ?? entries)
    setEntries(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }

  function changeWeek(next: string) {
    setWeek(next)
    setSelectedDay(null)
  }

  function openNew(mode: 'plan' | 'log') {
    const sport = sports.find(item => item.id === filter) ?? sports[0]
    if (!sport) return
    const now = new Date()
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    setEditor({
      mode,
      entry: {
        id: crypto.randomUUID(),
        sport: sport.id,
        sportLabel: sport.label,
        type: 'training',
        title: '',
        date: selectedDay ?? (week === thisWeek ? today : week),
        time: mode === 'plan' ? '18:00' : currentTime,
        duration: 60,
        status: mode === 'plan' ? 'planned' : 'done',
      },
    })
  }

  function saveEntry(entry: TrainingEntry) {
    changeEntries(current => [...current.filter(item => item.id !== entry.id), entry])
    setWeek(monday(entry.date))
    if (selectedDay) setSelectedDay(entry.date)
    if (filter && filter !== entry.sport) setSportFilter(entry.sport)
    setEditor(null)
    setAnnouncement('Einheit gespeichert.')
  }

  function deleteEntry(entry: TrainingEntry) {
    changeEntries(current => current.filter(item => item.id !== entry.id))
    setDeleted(entry)
    setAnnouncement('Einheit gelöscht.')
  }

  function restoreEntry() {
    if (!deleted) return
    changeEntries(current => [...current.filter(entry => entry.id !== deleted.id), deleted])
    setDeleted(null)
    setAnnouncement('Einheit wiederhergestellt.')
  }

  return <section className="training-screen" aria-label="Training">
    <header className="training-header">
      <h1>Training</h1>
      {sports.length > 0 && <div className="training-header-actions">
        <button className="btn secondary" onClick={() => openNew('plan')}><CalendarPlus size={18} /> Einheit planen</button>
        <button className="btn primary" onClick={() => openNew('log')}><Plus size={18} /> Training eintragen</button>
      </div>}
    </header>

    <section className="training-calendar" aria-label="Wochenkalender">
      <div className="training-calendar-head">
        <div className="training-calendar-title">
          <CalendarDays size={19} />
          <h2 aria-live="polite">{shortDate.format(atDay(week))} – {shortDate.format(atDay(endOfWeek))}</h2>
        </div>
        <div className="training-week-controls">
          <button className="training-week-today" onClick={() => changeWeek(thisWeek)}>Heute</button>
          <button className="training-icon-button" aria-label="Vorherige Woche" onClick={() => changeWeek(shiftDay(week, -7))}><ChevronLeft size={20} /></button>
          <button className="training-icon-button" aria-label="Nächste Woche" onClick={() => changeWeek(shiftDay(week, 7))}><ChevronRight size={20} /></button>
        </div>
      </div>

      <div className="training-days">
        {days.map((day, index) => {
          const count = weekEntries.filter(entry => entry.date === day).length
          return <button
            key={day}
            className="training-day"
            type="button"
            aria-label={`${longDate.format(atDay(day))}, ${count} ${count === 1 ? 'Einheit' : 'Einheiten'}`}
            aria-current={day === today ? 'date' : undefined}
            aria-pressed={day === selectedDay}
            onClick={() => setSelectedDay(day === selectedDay ? null : day)}
          >
            <span>{dayNames[index]}</span>
            <strong>{atDay(day).getDate()}</strong>
            <span className="training-day-dot" data-has-training={count > 0} />
          </button>
        })}
      </div>

      <div className="training-calendar-foot">
        <span><Check size={15} /> {num.format(totalMinutes)} min trainiert</span>
        <span><Clock3 size={15} /> {planned} geplant</span>
      </div>
    </section>

    <section className="training-agenda" aria-labelledby="training-agenda-title">
      <header className="training-agenda-head">
        <div>
          <h2 id="training-agenda-title">{selectedDay ? longDate.format(atDay(selectedDay)) : 'Einheiten'}</h2>
          {selectedDay && <button className="training-text-button" onClick={() => setSelectedDay(null)}>Ganze Woche</button>}
        </div>
        {sports.length > 1 && <select aria-label="Einheiten nach Sportart filtern" value={filter} onChange={event => setSportFilter(event.target.value)}>
          <option value="">Alle Sportarten</option>
          {sports.map(sport => <option key={sport.id} value={sport.id}>{sport.label}</option>)}
        </select>}
      </header>

      {deleted && <div className="training-notice">
        <span>Einheit gelöscht.</span>
        <button className="training-text-button" onClick={restoreEntry}>Rückgängig</button>
        <button className="training-icon-button" aria-label="Hinweis schließen" onClick={() => setDeleted(null)}><X size={17} /></button>
      </div>}
      {storageError && <p className="training-notice" role="alert">Speichern ist in diesem Browser derzeit nicht möglich. Deine Änderungen gelten für diese Ansicht.</p>}

      {visibleEntries.length ? <ul className="training-entries">
        {visibleEntries.map(entry => {
          const completed = entry.status === 'done'
          const sport = sports.find(item => item.id === entry.sport)?.label ?? entry.sportLabel
          const details = [entry.format, entry.technique, entry.score, entry.rounds !== undefined && `${entry.rounds} Runden`].filter(Boolean)
          const movement = [
            entry.steps !== undefined && `${num.format(entry.steps)} Schritte`,
            entry.distance !== undefined && `${num.format(entry.distance)} km`,
            entry.heartRate !== undefined && `Ø ${num.format(entry.heartRate)} bpm`,
          ].filter(Boolean)
          return <li className="training-entry" key={entry.id}>
            <div className="training-entry-head">
              <span className="training-entry-icon" data-completed={completed}>{completed ? <Check size={18} /> : <CalendarDays size={17} />}</span>
              <div className="training-entry-info">
                <div className="training-entry-kicker">{sport} · {typeNames[entry.type]}{entry.sample && <span> · Beispiel</span>}</div>
                <h3>{entry.title}</h3>
                <time dateTime={`${entry.date}T${entry.time}`}>{shortDate.format(atDay(entry.date))} · {entry.time} Uhr · {entry.duration} min</time>
              </div>
              <span className="training-status" data-completed={completed}>{completed ? 'Erledigt' : 'Geplant'}</span>
            </div>
            {details.length > 0 && <p className="training-entry-detail">{details.join(' · ')}</p>}
            {movement.length > 0 && <p className="training-entry-detail"><Activity size={14} /> {movement.join(' · ')} <small>manuell</small></p>}
            {entry.notes && <p className="training-entry-notes">{entry.notes}</p>}
            <div className="training-entry-actions">
              {!completed && <button className="training-action training-action-complete" onClick={() => setEditor({ mode: 'complete', entry })}><Check size={15} /> Abschließen</button>}
              <button className="training-action" onClick={() => setEditor({ mode: 'edit', entry })}><Pencil size={14} /> {completed ? 'Bearbeiten' : 'Verschieben'}</button>
              <button className="training-icon-button training-delete" aria-label={`${entry.title} löschen`} onClick={() => deleteEntry(entry)}><Trash2 size={16} /></button>
            </div>
          </li>
        })}
      </ul> : <div className="training-empty">
        <CalendarDays size={23} />
        <p>{sports.length === 0 ? 'Wähle eine Sportart, um Training zu planen oder einzutragen.' : selectedDay ? 'Für diesen Tag ist keine Einheit eingetragen.' : 'Für diese Woche ist keine Einheit eingetragen.'}</p>
      </div>}
    </section>

    <span className="sr-only" role="status">{announcement}</span>
    {editor && <EntryEditor editor={editor} sports={sports} onSave={saveEntry} onClose={() => setEditor(null)} />}
  </section>
}
