export const sportyStateKey = 'sporty.app.v1'
export type SportyTheme = 'system' | 'light' | 'dark'

export function readSportyTheme(): SportyTheme {
  try {
    const theme = JSON.parse(localStorage.getItem(sportyStateKey) ?? 'null')?.lab?.theme
    return theme === 'light' || theme === 'dark' ? theme : 'system'
  } catch {
    return 'system'
  }
}

export function watchSportyTheme(setting: SportyTheme) {
  const scheme = window.matchMedia('(prefers-color-scheme: dark)')
  const apply = () => {
    const theme = setting === 'system' ? (scheme.matches ? 'dark' : 'light') : setting
    document.documentElement.dataset.theme = theme
    const canvas = document.querySelector('.app--shared') ?? document.documentElement
    const color = getComputedStyle(canvas).getPropertyValue('--canvas').trim()
    if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
  }
  apply()
  scheme.addEventListener('change', apply)
  return () => scheme.removeEventListener('change', apply)
}
