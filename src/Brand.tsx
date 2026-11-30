import './brand.css'

export type SportyIcon = string

export function sportyIconUrl(icon: SportyIcon): string {
  if (icon === 'tennis') return '/images/sporty-icon-tennis.png?v=3'
  if (icon === 'bjj') return '/images/sporty-icon-bjj.png?v=3'
  return '/images/sporty-icon.png?v=3'
}

export function SportyMark({ sport = 'sporty', size = 46 }: { sport?: SportyIcon; size?: number }) {
  return (
    <img
      className="sporty-brand-mark"
      src={sportyIconUrl(sport)}
      alt=""
      width={size}
      height={size}
      draggable={false}
    />
  )
}
