import './brand.css'

export type SportyIcon = 'sporty' | 'tennis' | 'bjj'

const iconPaths: Record<SportyIcon, string> = {
  sporty: '/images/sporty-icon.png?v=2',
  tennis: '/images/sporty-icon-tennis.png',
  bjj: '/images/sporty-icon-bjj.png',
}

export function sportyIconUrl(icon: SportyIcon): string {
  return iconPaths[icon]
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
