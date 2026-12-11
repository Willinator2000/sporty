import { useId, type SVGProps } from 'react'

export type CustomSportIconId = 'tennis' | 'bjj' | 'fussball' | 'laufen' | 'basketball'

export function hasCustomSportIcon(sport: string | null | undefined): sport is CustomSportIconId {
  return sport === 'tennis' || sport === 'bjj' || sport === 'fussball' || sport === 'laufen' || sport === 'basketball'
}

export function SportIcon({ sport, size = 20, strokeWidth: _strokeWidth, className, ...rest }: {
  sport: string
  size?: number
  strokeWidth?: number
} & Omit<SVGProps<SVGSVGElement>, 'width' | 'height'>) {
  const uid = useId().replace(/:/g, '')
  const mergedClass = className ? `sport-icon ${className}` : 'sport-icon'
  const base = {
    width: size,
    height: size,
    viewBox: '0 0 96 96',
    fill: 'none',
    className: mergedClass,
    'aria-hidden': true as const,
    focusable: 'false' as const,
    ...rest,
  }

  switch (sport) {
    case 'tennis': {
      const clipId = `sport-tennis-clip-${uid}`
      const maskId = `sport-tennis-mask-${uid}`
      return (
        <svg {...base}>
          <g clipPath={`url(#${clipId})`}>
            <path d="M22.81 41.2 23.76 59.49 40.62 52.33M24.56 58.21 19.79 65.85" stroke="var(--sport-icon-ink, #292B2D)" strokeWidth="5" strokeLinejoin="round" />
            <mask id={maskId} style={{ maskType: 'luminance' }} maskUnits="userSpaceOnUse" x="24" y="11" width="35" height="41">
              <path d="M30.12 49.31C37.15 53.7 47.82 49.28 53.97 39.45 60.12 29.61 59.4 18.08 52.38 13.69 45.35 9.3 34.68 13.72 28.53 23.55 22.38 33.39 23.1 44.92 30.12 49.31Z" fill="white" />
            </mask>
            <g mask={`url(#${maskId})`}>
              <path d="M46.42 9.08 23.36 45.97M52.78 13.06 29.72 49.95M59.14 17.03 36.08 53.92M32.82 13.85 60.81 31.34M27.26 22.76 55.24 40.24M21.69 31.66 49.68 49.15" stroke="#C56843" strokeWidth="2.8" />
            </g>
            <path d="M55.88 40.64C49.07 51.53 37.01 56.27 28.93 51.22 20.85 46.17 19.82 33.25 26.62 22.36 33.43 11.47 45.49 6.73 53.57 11.78 61.65 16.83 62.68 29.75 55.88 40.64Z" stroke="var(--sport-icon-ink, #292B2D)" strokeWidth="7" />
            <path d="M23.37 63.66 20.19 61.67C19.13 61.01 17.74 61.33 17.09 62.39L10.33 73.2C9.67 74.25 9.99 75.64 11.04 76.3L14.22 78.29C15.28 78.95 16.67 78.63 17.33 77.57L24.08 66.76C24.74 65.71 24.42 64.32 23.37 63.66Z" fill="var(--sport-icon-ink, #292B2D)" />
            <circle cx="69" cy="64.5" r="17.25" fill="#C56843" />
            <path d="M58.5 51.75C68.25 57 68.25 72 58.5 77.25M79.5 51.75C69.75 57 69.75 72 79.5 77.25" stroke="var(--sport-icon-ink, #292B2D)" strokeWidth="3.6" strokeLinecap="round" />
          </g>
          <defs>
            <clipPath id={clipId}>
              <rect width="96" height="96" fill="white" />
            </clipPath>
          </defs>
        </svg>
      )
    }

    case 'bjj':
      return (
        <svg {...base}>
          <path d="M10.5 26.25 39.75 31.5H56.25L85.5 26.25V42L57.75 47.25H38.25L10.5 42V26.25Z" fill="var(--sport-icon-bjj, #252C4A)" />
          <path d="M34.5 41.25 48 48.75 29.25 81 15 72.75 34.5 41.25Z" fill="var(--sport-icon-bjj, #252C4A)" />
          <path d="M49.5 45 63 38.25 81 74.25 67.5 81 49.5 45Z" fill="var(--sport-icon-bjj, #252C4A)" />
          <path d="M61.5 69 75 62.25 79.5 71.25 66 78 61.5 69Z" fill="#E63946" />
          <path d="M62.25 70.5 75.75 63.75 76.5 65.25 63 72 62.25 70.5Z" fill="#FFFFFF" />
          <path d="M64.5 75 78 68.25 78.75 69.75 65.25 76.5 64.5 75Z" fill="#FFFFFF" />
          <path d="M36.75 27.75H59.25V50.25H36.75V27.75Z" fill="var(--sport-icon-bjj-knockout, #FFFFFF)" />
          <path d="M39 30H57V48H39V30Z" fill="var(--sport-icon-bjj, #252C4A)" />
        </svg>
      )

    case 'fussball': {
      const maskId = `sport-fussball-mask-${uid}`
      return (
        <svg {...base}>
          <circle cx="48" cy="42" r="31.5" fill="#009B72" stroke="var(--sport-icon-ink, #202A29)" strokeWidth="3.2" />
          <mask id={maskId} style={{ maskType: 'luminance' }} maskUnits="userSpaceOnUse" x="16" y="10" width="64" height="64">
            <circle cx="48" cy="42" r="31.5" fill="white" />
          </mask>
          <g mask={`url(#${maskId})`}>
            <path d="M48 29.25V20.25M61.5 39 70.5 36M56.25 54.75 62.25 64.5M39.75 54.75 33.75 64.5M34.5 39 25.5 36" stroke="#18201F" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M48 29.25 61.5 39 56.25 54.75H39.75L34.5 39 48 29.25Z" fill="#18201F" />
            <path d="M36 9.75H60L57.75 17.25 48 21.75 38.25 17.25 36 9.75Z" fill="#18201F" />
            <path d="M72 21.75 82.5 33 81.75 47.25 73.5 48.75 67.5 36.75 72 21.75Z" fill="#18201F" />
            <path d="M62.25 61.5 72.75 63 65.25 75 52.5 77.25V68.25L62.25 61.5Z" fill="#18201F" />
            <path d="M33.75 61.5 43.5 68.25V77.25L30.75 75 23.25 63 33.75 61.5Z" fill="#18201F" />
            <path d="M24 21.75 28.5 36.75 22.5 48.75 14.25 47.25 13.5 33 24 21.75Z" fill="#18201F" />
          </g>
          <path d="M10.5 62.25C17.25 83.25 51 90 85.5 69.75 66 87.75 33 91.5 18 78.75 13.5 75 11.25 69 10.5 62.25Z" fill="#009B72" />
        </svg>
      )
    }

    case 'laufen':
      return (
        <svg {...base}>
          <path d="M9 35.25H18" stroke="var(--sport-icon-ink, #202B33)" strokeWidth="5.2" strokeLinecap="round" />
          <path d="M5.25 44.25H15.75" stroke="var(--sport-icon-ink, #202B33)" strokeWidth="5.2" strokeLinecap="round" />
          <path d="M24 32.25C28.5 32.25 29.25 40.5 36 41.25L44.25 30C45.75 27.75 48.75 28.5 50.25 31.5L57 42.75C63 50.25 72 51.75 80.25 54 85.5 55.5 89.25 60 89.25 65.25L81.75 69.75 22.5 68.25C18 66.75 17.25 63 18.75 57.75L24 32.25Z" fill="#19C9C8" />
          <path d="M24 32.25C28.5 32.25 29.25 40.5 36 41.25L44.25 30C45.75 27.75 48.75 28.5 50.25 31.5L51.75 34.5 38.25 48.75C35.25 51.75 30.75 51 27.75 48L21.75 42 24 32.25Z" fill="#202B33" />
          <path d="M18.75 57.75C31.5 62.25 42.75 63 54.75 60.75 68.25 57.75 78 62.25 89.25 61.5V66C89.25 69.75 85.5 72.75 81 72.75H27.75C21.75 72.75 17.25 69.75 17.25 65.25L18.75 57.75Z" fill="#202B33" />
          <path d="M25.5 66.75C37.5 69 48 69 58.5 66" stroke="#19C9C8" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M48 38.25 54.75 36.75M51.75 44.25 59.25 42M57.75 49.5 64.5 47.25" stroke="#202B33" strokeWidth="4" strokeLinecap="round" />
        </svg>
      )

    case 'basketball':
      return (
        <svg {...base}>
          <circle cx="48" cy="41.25" r="32.25" fill="#DE8A32" stroke="var(--sport-icon-ink, #242629)" strokeWidth="5" />
          <path d="M48 9V73.5M15.75 41.25H80.25" stroke="#1E2022" strokeWidth="4.2" />
          <path d="M26.25 17.25C40.5 29.25 40.5 53.25 26.25 65.25M69.75 17.25C55.5 29.25 55.5 53.25 69.75 65.25" stroke="#1E2022" strokeWidth="4.2" />
          <path d="M15.75 73.5C31.5 87 64.5 87 80.25 73.5" stroke="var(--sport-icon-ink, #242629)" strokeWidth="5.2" strokeLinecap="round" />
        </svg>
      )

    default:
      return (
        <svg {...base} viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7v10M7 12h10" />
        </svg>
      )
  }
}
