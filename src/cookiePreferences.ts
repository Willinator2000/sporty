export type CookieChoice = 'necessary' | 'all'

const consentName = 'sporty_cookie_choice_v1'
const feedName = 'sporty_feed_filter_v1'
const day = 86_400

function readCookie(name: string) {
  return document.cookie.split(';').map(part => part.trim())
    .find(part => part.startsWith(name + '='))?.slice(name.length + 1)
}

function writeCookie(name: string, value: string, maxAge: number) {
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${name}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`
}

function readConsent(): { choice: CookieChoice; remaining: number } | null {
  const [choice, seconds] = (readCookie(consentName) ?? '').split('.')
  const expiry = Number(seconds)
  const remaining = expiry - Math.floor(Date.now() / 1000)
  if ((choice === 'necessary' || choice === 'all') && Number.isSafeInteger(expiry) && remaining > 0) {
    return { choice, remaining }
  }
  return null
}

export function readCookieChoice(): CookieChoice | null {
  return readConsent()?.choice ?? null
}

export function saveCookieChoice(choice: CookieChoice) {
  const lifetime = 180 * day
  writeCookie(consentName, `${choice}.${Math.floor(Date.now() / 1000) + lifetime}`, lifetime)
  if (choice === 'necessary') writeCookie(feedName, '', 0)
}

export function readSavedFeedPreference() {
  return readCookieChoice() === 'all' && readCookie(feedName) === 'saved'
}

export function saveFeedPreference(saved: boolean) {
  const consent = readConsent()
  if (consent?.choice === 'all') {
    writeCookie(feedName, saved ? 'saved' : 'new', Math.min(30 * day, consent.remaining))
  }
}
