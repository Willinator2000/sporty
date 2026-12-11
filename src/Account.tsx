import { useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../pilot/src/data'

const providerLabels = { apple: 'Apple', google: 'Google' } as const
type Provider = keyof typeof providerLabels
type Account = { id: string; provider: Provider }
type Session = { providers: Record<Provider, boolean>; account: Account | null }

const outcomes = {
  cancelled: 'Die Anmeldung wurde abgebrochen.',
  expired: 'Diese Anmeldung ist abgelaufen. Starte sie bitte erneut.',
  failed: 'Die Anmeldung konnte nicht abgeschlossen werden. Versuche es erneut.',
  ok: '',
} as const

function readOutcome() {
  const value = new URLSearchParams(location.search).get('anmeldung')
  return value && Object.hasOwn(outcomes, value) ? value as keyof typeof outcomes : null
}

export function useSportyAccount(enabled: boolean) {
  const [outcome] = useState(() => enabled ? readOutcome() : null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(enabled)
  const [readError, setReadError] = useState('')
  const [message, setMessage] = useState<string>(outcome ? outcomes[outcome] : '')
  const [attempt, setAttempt] = useState(0)
  const [pending, setPending] = useState<Provider | 'sign-out' | null>(null)
  const operation = useRef(false)

  useEffect(() => {
    if (!outcome) return
    const url = new URL(location.href)
    url.searchParams.delete('anmeldung')
    history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  }, [outcome])

  useEffect(() => {
    if (!enabled) return
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      operation.current = false
      setPending(null)
      setAttempt((previous) => previous + 1)
    }
    window.addEventListener('pageshow', restored)
    return () => window.removeEventListener('pageshow', restored)
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    void api<Session>('/account', { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return
      setSession(result)
      setReadError('')
      if (outcome === 'ok' && !result.account) setMessage('Sporty konnte die Anmeldung nicht bestätigen. Versuche es erneut.')
    }).catch((reason) => {
      if (!controller.signal.aborted) setReadError(errorMessage(reason))
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [attempt, enabled, outcome])

  async function signIn(provider: Provider) {
    if (operation.current || !session?.providers[provider]) return
    operation.current = true
    setPending(provider)
    setMessage('')
    try {
      const { url } = await api<{ url: string }>('/account/' + provider + '/start', { method: 'POST' })
      window.location.assign(url)
    } catch (reason) {
      setMessage(errorMessage(reason))
      setPending(null)
      operation.current = false
    }
  }

  async function signOut() {
    if (operation.current) return
    operation.current = true
    setPending('sign-out')
    setMessage('')
    try {
      await api('/account/sign-out', { method: 'POST' })
      setSession((current) => current && { ...current, account: null })
      setMessage('Du bist abgemeldet.')
    } catch (reason) {
      setMessage(errorMessage(reason))
    } finally {
      setPending(null)
      operation.current = false
    }
  }

  function retry() {
    setReadError('')
    setLoading(true)
    setAttempt((previous) => previous + 1)
  }

  return { enabled, outcome, session, loading, readError, message, pending, signIn, signOut, retry }
}

export type SportyAccount = ReturnType<typeof useSportyAccount>

export function AccountOptions({ auth }: { auth: SportyAccount }) {
  const account = auth.session?.account
  const providers = Object.keys(providerLabels) as Provider[]
  const unavailable = auth.session && providers.filter((provider) => !auth.session?.providers[provider])
  return <div className="account-options">
    {auth.loading && <p className="account-note" role="status">Anmeldung wird geprüft …</p>}
    {auth.readError && <>
      <p className="account-note" role="alert">{auth.readError}</p>
      <button className="btn secondary" type="button" onClick={auth.retry}>Erneut versuchen</button>
    </>}
    {account ? <>
      <p className="account-note">Angemeldet mit {providerLabels[account.provider]}.</p>
      <button type="button" className="btn secondary" disabled={Boolean(auth.pending)} onClick={() => void auth.signOut()}>
        {auth.pending === 'sign-out' ? 'Wird abgemeldet …' : 'Abmelden'}
      </button>
    </> : <>
      <div className="account-providers">
        {providers.map((provider) => <button key={provider} type="button" className={`btn provider provider-${provider}`}
          disabled={!auth.session?.providers[provider] || Boolean(auth.pending)}
          onClick={() => void auth.signIn(provider)}>
          <img src={`/images/sign-in-${provider}.png`} alt="" aria-hidden="true" />
          {auth.pending === provider ? `Öffne ${providerLabels[provider]} …` : `Mit ${providerLabels[provider]} fortfahren`}
        </button>)}
      </div>
      {unavailable && unavailable.length > 0 && <p className="account-note">
        {unavailable.length === 2 ? 'Apple- und Google-Anmeldung werden eingerichtet.' : `Die Anmeldung mit ${providerLabels[unavailable[0]]} wird eingerichtet.`}
      </p>}
    </>}
    {auth.message && <p className="account-note" role="status">{auth.message}</p>}
  </div>
}

export function AccountPanel({ auth }: { auth: SportyAccount }) {
  return <section className="sp-profile-panel" aria-labelledby="account-heading">
    <div className="sp-profile-sectionhead"><h2 id="account-heading">Sporty-Konto</h2></div>
    <AccountOptions auth={auth} />
  </section>
}
