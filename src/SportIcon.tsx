import type { SVGProps } from 'react'

export type CustomSportIconId = 'tennis' | 'bjj' | 'fussball' | 'laufen' | 'basketball'

export function hasCustomSportIcon(sport: string | null | undefined): sport is CustomSportIconId {
  return sport === 'tennis' || sport === 'bjj' || sport === 'fussball' || sport === 'laufen' || sport === 'basketball'
}

export function SportIcon({ sport, size = 20, strokeWidth = 1.8, ...rest }: {
  sport: string
  size?: number
  strokeWidth?: number
} & Omit<SVGProps<SVGSVGElement>, 'width' | 'height'>) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    ...rest,
  }

  switch (sport) {
    case 'tennis':
      return <svg {...common}>
        <circle cx="12" cy="12" r="9.25" />
        <path d="M5.6 5.6c2.6 2.1 4.1 4.4 4.1 6.4s-1.5 4.3-4.1 6.4" />
        <path d="M18.4 5.6c-2.6 2.1-4.1 4.4-4.1 6.4s1.5 4.3 4.1 6.4" />
      </svg>
    case 'bjj':
      return <svg {...common}>
        <path d="M3 10.2h18M3 13.8h6.2m5.6 0H21" />
        <rect x="8.8" y="8.8" width="6.4" height="5.6" rx="1.6" />
        <path d="M10.4 14.4 6.8 20.5H10l2-3.4 2 3.4h3.2l-3.6-6.1" />
      </svg>
    case 'fussball':
      return <svg {...common}>
        <circle cx="12" cy="12" r="9.25" />
        <polygon points="12,7.6 15.8,10.4 14.3,14.8 9.7,14.8 8.2,10.4" />
        <path d="M12 7.6V2.9M15.8 10.4l4.5-1.5M14.3 14.8l2.8 4M9.7 14.8l-2.8 4M8.2 10.4 3.7 8.9" />
      </svg>
    case 'laufen':
      return <svg {...common}>
        <path d="M3.5 16.5h15.2c1.4 0 2.3-.9 2.3-2.1 0-1-.7-1.9-1.8-2.1l-4.2-.8-2.7-4.3c-.3-.5-1-.6-1.5-.2l-1.5 1.3c-1.1 1-2.7 1.2-4 .5L3.8 8c-.6 1.5-.8 3.6-.3 6.2v2.3Z" />
        <path d="M3.5 19.2h16.8M9.6 12.2l2.1-.9M11.6 14.2l2.1-.8" />
      </svg>
    case 'basketball':
      return <svg {...common}>
        <circle cx="12" cy="12" r="9.25" />
        <path d="M2.8 12h18.4M12 2.8v18.4" />
        <path d="M5.6 5.6c2.2 2 3.4 4.1 3.4 6.4s-1.2 4.4-3.4 6.4M18.4 5.6c-2.2 2-3.4 4.1-3.4 6.4s1.2 4.4 3.4 6.4" />
      </svg>
    default:
      return <svg {...common}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7v10M7 12h10" />
      </svg>
  }
}
