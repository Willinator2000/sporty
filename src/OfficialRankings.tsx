import { useState } from 'react'
import { ExternalLink, Trophy } from 'lucide-react'
import { formatFreshnessBadge, rankingsBySport } from './sportRankings'
import { coreRoundSports, describeSport, type Sport } from './sports'

const formatPoints = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

const availableRankingSports: Sport[] = [
  ...coreRoundSports.filter((item) => (rankingsBySport[item]?.length ?? 0) > 0),
  ...Object.keys(rankingsBySport).filter(
    (item) => !coreRoundSports.includes(item as (typeof coreRoundSports)[number]) && (rankingsBySport[item]?.length ?? 0) > 0,
  ),
]

export function OfficialRankings({ sport }: { sport: Sport | null }) {
  const [localSport, setLocalSport] = useState<Sport>(availableRankingSports[0] ?? 'tennis')
  const selectedSport = sport ?? localSport
  const categories = rankingsBySport[selectedSport] ?? []
  const [selectedCategory, setSelectedCategory] = useState('')
  const current = categories.find(({ id }) => selectedCategory === id) ?? categories[0]
  const hasPoints = current?.rows?.some((row) => row.points !== undefined) ?? false
  const metricLabel = current?.metricLabel ?? 'Punkte'

  return (
    <>
      <div className="spx-section-heading">
        <div>
          <h2>Bestenlisten</h2>
          <p className="spx-sync-caption">Datenstand je Quelle</p>
        </div>
      </div>
      {!sport && (
        <div className="spx-rank-tools">
          <label className="spx-city">
            <select
              aria-label="Sportart für die Bestenliste"
              value={selectedSport}
              onChange={(event) => {
                setLocalSport(event.target.value)
                setSelectedCategory('')
              }}
            >
              {availableRankingSports.map((item) => (
                <option key={item} value={item}>
                  {describeSport(item).label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {categories.length > 1 && (
        <div className="spx-filters spx-rank-context" role="group" aria-label="Offizielle Rangliste wählen">
          {categories.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === current?.id}
              onClick={() => setSelectedCategory(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {current ? (
        <div className="spx-ranking-card">
          <div className="spx-rank-title">
            <div>
              <h3>{current.label}</h3>
              <span>{current.category} · {current.organisation}</span>
            </div>
            <div className="spx-rank-badges">
              <span className="spx-freshness-badge">{formatFreshnessBadge(current.updatedAt)}</span>
              <Trophy size={22} aria-hidden="true" />
            </div>
          </div>
          {current.rows && current.rows.length > 0 && (
            <table aria-label={`${current.label} · Top ${current.rows.length}`}>
              <thead>
                <tr>
                  <th scope="col">Rang</th>
                  <th scope="col">Name</th>
                  {hasPoints && <th scope="col">{metricLabel}</th>}
                </tr>
              </thead>
              <tbody>
                {current.rows.map((row, index) => (
                  <tr key={`${row.name}-${index}`}>
                    <td>
                      <span className={index === 0 ? 'spx-rank-first' : undefined}>{index + 1}</span>
                    </td>
                    <th scope="row">
                      {row.name}
                      {row.club && <span className="spx-ranking-club">{row.club}</span>}
                    </th>
                    {hasPoints && <td>{row.points === undefined ? '—' : formatPoints.format(row.points)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <a className="spx-source-link" href={current.href} target="_blank" rel="noopener noreferrer">
            Offizielle Rangliste von {current.organisation} <ExternalLink size={15} aria-hidden="true" />
          </a>
        </div>
      ) : (
        <div className="spx-empty">
          <Trophy size={23} aria-hidden="true" /> Für {describeSport(selectedSport).label} ist noch keine offizielle Rangliste hinterlegt.
        </div>
      )}
    </>
  )
}
