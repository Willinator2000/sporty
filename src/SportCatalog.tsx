import { useId, useState } from 'react'
import { Check, Plus, Search } from 'lucide-react'
import { customSportId, describeSport, popularSports, searchSports, sportCategories, type Sport } from './sports'

export function SportCatalog({ selected, onChange, requireSport = false }: {
  selected: Sport[]
  onChange: (sports: Sport[]) => void
  requireSport?: boolean
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [showAll, setShowAll] = useState(false)
  const queryId = useId()
  const browsing = query.trim() || category || showAll
  const results = browsing ? searchSports(query, category) : popularSports.map(describeSport)
  const customId = customSportId(query)
  const knownInResults = customId && results.some(({ id }) => id === customId)
  const ownSport = customId && !knownInResults && !selected.some((id) => id.toLowerCase() === customId.toLowerCase())

  function toggle(id: Sport) {
    if (selected.includes(id)) {
      if (!requireSport || selected.length > 1) onChange(selected.filter((item) => item !== id))
      return
    }
    onChange([...selected, id])
  }

  return <div className="sport-catalog">
    <div className="catalog-controls">
      <label className="catalog-search" htmlFor={queryId}><Search size={17} />
        <input id={queryId} type="search" placeholder="Sportart suchen" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <select aria-label="Sportkategorie" value={category} onChange={(event) => { setCategory(event.target.value); setShowAll(true) }}>
        <option value="">Alle Kategorien</option>
        {sportCategories.map((item) => <option key={item}>{item}</option>)}
      </select>
    </div>
    {!!selected.length && <div className="catalog-selected" aria-label="Ausgewählte Sportarten">
      {selected.map((id) => <button className="choice-chip" type="button" aria-pressed="true" key={id}
          onClick={() => toggle(id)} disabled={requireSport && selected.length === 1}>
        <Check size={14} /> {describeSport(id).label}
      </button>)}
    </div>}
    <div className="catalog-list" aria-label="Sportarten">
      {results.map(({ id, label, category: sportCategory }) => <button key={id} type="button"
        aria-pressed={selected.includes(id)} onClick={() => toggle(id)} disabled={requireSport && selected.length === 1 && selected.includes(id)}>
        <span><strong>{label}</strong><small>{sportCategory}</small></span>
        {selected.includes(id) ? <Check size={18} /> : <Plus size={18} />}
      </button>)}
    </div>
    {ownSport && <button className="btn secondary catalog-more" type="button" onClick={() => { toggle(customId); setQuery('') }}>
      <Plus size={17} /> „{query.trim()}“ hinzufügen
    </button>}
    {!browsing && <button className="btn plain catalog-more" type="button" onClick={() => setShowAll(true)}>Alle Sportarten anzeigen</button>}
  </div>
}
