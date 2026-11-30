import { useState } from 'react'
import { ExternalLink, Trophy } from 'lucide-react'
import { rankingsBySport } from './sportRankings'
import { describeSport, type Sport } from './sports'

const formatPoints = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

export function OfficialRankings({ sport }: { sport: Sport | null }) {
  const [localSport, setLocalSport] = useState<Sport>('tennis')
  const selectedSport = sport ?? localSport
  const categories = rankingsBySport[selectedSport] ?? []
  const [selectedCategory, setSelectedCategory] = useState('')
  const current = categories.find(({ id }) => selectedCategory === id) ?? categories[0]
  const points = current?.rows?.some((row) => row.points !== undefined)

  return <>
    <div className="spx-section-heading"><h2>Bestenlisten</h2></div>
    {!sport && <div className="spx-rank-tools"><label className="spx-city"><select aria-label="Sportart für die Bestenliste" value={selectedSport}
      onChange={(event) => { setLocalSport(event.target.value); setSelectedCategory('') }}>
      {Object.keys(rankingsBySport).map((item) => <option key={item} value={item}>{describeSport(item).label}</option>)}
    </select></label></div>}
    {categories.length > 1 && <div className="spx-filters spx-rank-context" role="group" aria-label="Offizielle Rangliste wählen">
      {categories.map(({ id, label }) => <button key={id} type="button" aria-pressed={id === current?.id} onClick={() => setSelectedCategory(id)}>{label}</button>)}
    </div>}
    {current ? <div className="spx-ranking-card">
      <div className="spx-rank-title"><div><h3>{current.label}</h3>
        <span>{current.category}{current.date && ` · Stand ${current.date}`}</span>
      </div><Trophy size={24} aria-hidden="true" /></div>
      {current.rows && <table aria-label={`${current.label} · Top ${current.rows.length}`}>
        <thead><tr><th scope="col">Rang</th><th scope="col">Name</th>{points && <th scope="col">Punkte</th>}</tr></thead>
        <tbody>{current.rows.map(({ name, points: score, club }, index) => <tr key={name}>
          <td><span className={index === 0 ? 'spx-rank-first' : undefined}>{index + 1}</span></td>
          <th scope="row">{name}{club && <span className="spx-ranking-club">{club}</span>}</th>
          {points && <td>{score === undefined ? '—' : formatPoints.format(score)}</td>}
        </tr>)}</tbody>
      </table>}
      <a className="spx-source-link" href={current.href} target="_blank" rel="noopener noreferrer">Offizielle Rangliste von {current.organisation} <ExternalLink size={15} /></a>
    </div> : <div className="spx-empty"><Trophy size={23} /> Für {describeSport(selectedSport).label} ist noch keine offizielle Rangliste hinterlegt.</div>}
  </>
}
