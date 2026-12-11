import './brand.css'

export type SportyIcon = string

const BRAND_ACCENT: Record<string, string> = {
  sporty: '#DF643F',
  tennis: '#C56843',
  bjj: '#4F6BED',
  fussball: '#009B72',
  laufen: '#19C9C8',
  basketball: '#DE8A32',
}

export function sportyIconUrl(icon: SportyIcon): string {
  if (icon === 'tennis') return '/images/sporty-icon-tennis.png?v=4'
  if (icon === 'bjj') return '/images/sporty-icon-bjj.png?v=4'
  return '/images/sporty-icon.svg?v=5'
}

export function SportyMark({ sport = 'sporty', size = 46 }: { sport?: SportyIcon; size?: number }) {
  const ribbonAccent = BRAND_ACCENT[sport] ?? BRAND_ACCENT.sporty
  return (
    <svg
      className="sporty-brand-mark"
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M28.5 4.5H67.5C84.75 4.5 91.5 11.25 91.5 28.5V67.5C91.5 84.75 84.75 91.5 67.5 91.5H28.5C11.25 91.5 4.5 84.75 4.5 67.5V28.5C4.5 11.25 11.25 4.5 28.5 4.5Z"
        className="sporty-brand-shell"
      />
      <path
        d="M72 32.25L62.25 38.25C60.75 33 57.75 30.75 51.75 30.75H44.25C36.75 30.75 32.25 34.5 32.25 39C32.25 42.75 35.25 45 40.5 45H51L42.75 55.5H39.75C27.75 55.5 21 49.5 21 39.75C21 28.5 30.75 20.25 44.25 20.25H52.5C63 20.25 69.75 24.75 72 32.25Z"
        fill={ribbonAccent}
      />
      <path
        d="M24 63.75L33.75 57.75C35.25 63 38.25 65.25 44.25 65.25H51.75C59.25 65.25 63.75 61.5 63.75 57C63.75 53.25 60.75 51 55.5 51H45L53.25 40.5H56.25C68.25 40.5 75 46.5 75 56.25C75 67.5 65.25 75.75 51.75 75.75H43.5C33 75.75 26.25 71.25 24 63.75Z"
        fill="#F7F3E9"
      />
    </svg>
  )
}
