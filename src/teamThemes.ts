export interface TeamTheme {
  id: string
  name: string
  shortName: string
  sport: 'fussball' | 'basketball'
  accentLight: string
  accentDark: string
  inkLight: string
  inkDark: string
  bannerBg: string
}

export const teamThemes: readonly TeamTheme[] = [
  // Fußball
  { id: 'hertha', name: 'Hertha BSC', shortName: 'Hertha', sport: 'fussball', accentLight: '#174EA6', accentDark: '#74AEFF', inkLight: '#FFFFFF', inkDark: '#091529', bannerBg: '#12294F' },
  { id: 'union', name: '1. FC Union Berlin', shortName: 'Union', sport: 'fussball', accentLight: '#B82121', accentDark: '#FF8A8A', inkLight: '#FFFFFF', inkDark: '#260808', bannerBg: '#4A1414' },
  { id: 'bvb', name: 'Borussia Dortmund', shortName: 'BVB', sport: 'fussball', accentLight: '#9A7800', accentDark: '#F6CC26', inkLight: '#FFFFFF', inkDark: '#1A1604', bannerBg: '#30280A' },
  { id: 'bayern', name: 'FC Bayern München', shortName: 'Bayern', sport: 'fussball', accentLight: '#A81732', accentDark: '#FF869C', inkLight: '#FFFFFF', inkDark: '#24070D', bannerBg: '#47121E' },
  { id: 'frankfurt', name: 'Eintracht Frankfurt', shortName: 'SGE', sport: 'fussball', accentLight: '#B82626', accentDark: '#F28B82', inkLight: '#FFFFFF', inkDark: '#1F0A0A', bannerBg: '#2C1414' },
  { id: 'hsv', name: 'Hamburger SV', shortName: 'HSV', sport: 'fussball', accentLight: '#12559C', accentDark: '#7AC0FF', inkLight: '#FFFFFF', inkDark: '#081829', bannerBg: '#102C4A' },
  { id: 'real', name: 'Real Madrid', shortName: 'Real', sport: 'fussball', accentLight: '#7D6014', accentDark: '#E8CC7D', inkLight: '#FFFFFF', inkDark: '#1B1506', bannerBg: '#2A2314' },
  { id: 'barca', name: 'FC Barcelona', shortName: 'Barça', sport: 'fussball', accentLight: '#1D428A', accentDark: '#87AEFF', inkLight: '#FFFFFF', inkDark: '#0A152C', bannerBg: '#241838' },
  // Basketball
  { id: 'alba', name: 'ALBA Berlin', shortName: 'ALBA', sport: 'basketball', accentLight: '#9E7400', accentDark: '#FFD23F', inkLight: '#FFFFFF', inkDark: '#1C1603', bannerBg: '#2F260B' },
  { id: 'lakers', name: 'LA Lakers', shortName: 'Lakers', sport: 'basketball', accentLight: '#6A2E9C', accentDark: '#D2A6FF', inkLight: '#FFFFFF', inkDark: '#1A0B29', bannerBg: '#2C1842' },
  { id: 'bulls', name: 'Chicago Bulls', shortName: 'Bulls', sport: 'basketball', accentLight: '#B21E28', accentDark: '#FF8991', inkLight: '#FFFFFF', inkDark: '#24080A', bannerBg: '#421418' },
  { id: 'celtics', name: 'Boston Celtics', shortName: 'Celtics', sport: 'basketball', accentLight: '#146B3A', accentDark: '#7EE2A8', inkLight: '#FFFFFF', inkDark: '#071E11', bannerBg: '#113420' },
]

const storageKey = 'sporty.team.v1'

export function teamsForSport(sport: string | null | undefined): TeamTheme[] {
  if (sport !== 'fussball' && sport !== 'basketball') return []
  return teamThemes.filter(t => t.sport === sport)
}

export function readSelectedTeams(): Partial<Record<string, string>> {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || 'null')
    return raw && typeof raw === 'object' ? raw : {}
  } catch {
    return {}
  }
}

export function saveSelectedTeam(sport: string, teamId: string | null): Partial<Record<string, string>> {
  const next = { ...readSelectedTeams() }
  if (teamId) next[sport] = teamId
  else delete next[sport]
  try {
    localStorage.setItem(storageKey, JSON.stringify(next))
  } catch {
    // Ignore storage quota errors
  }
  return next
}

export function resolveTeamTheme(sport: string | null | undefined, selected: Partial<Record<string, string>>): TeamTheme | null {
  if (!sport) return null
  const id = selected[sport]
  if (!id) return null
  return teamThemes.find(t => t.sport === sport && t.id === id) ?? null
}
