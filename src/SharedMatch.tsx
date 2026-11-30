/// <reference types="vite/client" />
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, CalendarDays, Clipboard, LockKeyhole, MapPin, MessageCircle, Send, UserRoundCheck } from 'lucide-react'
import './sharedMatch.css'

type Role = 'host' | 'guest'
type SharedMessage = { id: number; sender: Role; body: string; sentAt: string }
type Room = { title: string; venue: string; startsAt: string; role: Role; guestJoined: boolean; messages: SharedMessage[] }
type Session = { credential: string; claim: boolean }
type Operation = 'snapshot' | 'issue_guest' | 'join_guest' | 'send'

const storageKey = 'sporty.pilot.session.v1'
const credentialPattern = /^[0-9a-f]{64}$/
const projectUrl = String(import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/u, '')
const publishableKey = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '')
export const hasConnection = projectUrl.startsWith('https://') && publishableKey.startsWith('sb_publishable_')
const matchDate = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })
const chatTime = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })

class RoomRequestError extends Error {
  status: number
  constructor(status: number) {
    super('Sporty pilot request failed')
    this.status = status
  }
}

async function requestRoom<T>(operation: Operation, body: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${projectUrl}/rest/v1/rpc/sporty_pilot_${operation}`, {
    method: 'POST',
    headers: { apikey: publishableKey, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  })
  if (!response.ok) throw new RoomRequestError(response.status)
  return (operation === 'snapshot' ? await response.json() : undefined) as T
}

function readSession(): Session | null {
  if (!hasConnection) return null
  const incoming = new URLSearchParams(window.location.hash.slice(1))
  if (incoming.has('invite')) {
    const token = incoming.get('invite') ?? ''
    return credentialPattern.test(token) ? { credential: token, claim: true } : null
  }
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(storageKey) ?? 'null') as Session | null
    return saved && credentialPattern.test(saved.credential) ? saved : null
  } catch {
    return null
  }
}

function rememberSession(session: Session | null) {
  try {
    if (session) window.sessionStorage.setItem(storageKey, JSON.stringify(session))
    else window.sessionStorage.removeItem(storageKey)
  } catch { /* The active room can still work until this tab reloads. */ }
}

function randomHex(bytes: number) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

function guestUrl(token: string) {
  const url = new URL(window.location.pathname, window.location.origin)
  url.searchParams.set('shared-match', '1')
  url.hash = new URLSearchParams({ invite: token }).toString()
  return url.toString()
}

function isDenied(error: unknown) {
  return error instanceof RoomRequestError && [401, 403].includes(error.status)
}

export function SharedMatch({ onClose }: { onClose?: () => void }) {
  const [session, setSession] = useState(readSession)
  const [room, setRoom] = useState<Room | null>(null)
  const [password, setPassword] = useState('')
  const [draft, setDraft] = useState('')
  const [guestLink, setGuestLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const pendingMessage = useRef<{ id: string; body: string } | null>(null)

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    if (!fragment.has('invite')) return
    rememberSession(session)
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    if (!session && hasConnection) setError('Dieser Einladungslink ist ungültig.')
    // Read and remove the invitation fragment once at entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!session || !hasConnection) return
    const controller = new AbortController()
    let pending = false
    let claim = session.claim

    async function sync() {
      if (!session || pending || controller.signal.aborted) return
      pending = true
      try {
        const body = { credential: session.credential }
        if (claim) {
          await requestRoom('join_guest', body, controller.signal)
          claim = false
        }
        const latest = await requestRoom<Room>('snapshot', body, controller.signal)
        if (!controller.signal.aborted) {
          setRoom(latest)
          setError('')
          rememberSession({ ...session, claim: false })
        }
      } catch (cause) {
        if (controller.signal.aborted) return
        if (isDenied(cause)) {
          rememberSession(null)
          setSession(null)
          setRoom(null)
          setError('Der Zugang zum Match ist ungültig oder abgelaufen.')
        } else {
          setError('Die Verbindung zum Match ist gerade unterbrochen. Sporty versucht es erneut.')
        }
      } finally {
        pending = false
      }
    }

    void sync()
    const interval = window.setInterval(() => { if (!document.hidden) void sync() }, 3000)
    return () => {
      controller.abort()
      window.clearInterval(interval)
    }
  }, [session])

  function openHost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const credential = password.trim()
    if (!credentialPattern.test(credential)) {
      setError('Gib den vollständigen Testschlüssel ein.')
      return
    }
    setPassword('')
    setError('')
    setSession({ credential, claim: false })
  }

  function leaveRoom() {
    rememberSession(null)
    setSession(null)
    setRoom(null)
    setGuestLink('')
    setDraft('')
    pendingMessage.current = null
    setNotice('')
    setError('')
  }

  async function issueInvite() {
    if (!session || room?.role !== 'host' || busy) return
    setBusy(true)
    setNotice('')
    try {
      const invite = randomHex(32)
      await requestRoom('issue_guest', { credential: session.credential, invite })
      setGuestLink(guestUrl(invite))
      setNotice('Der Link ist für einen Gast und 24 Stunden gültig.')
    } catch {
      setNotice('Die Einladung konnte nicht erstellt werden. Aktualisiere das Match und versuche es erneut.')
    } finally {
      setBusy(false)
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(guestLink)
      setNotice('Einladungslink kopiert.')
    } catch {
      setNotice('Markiere den Link im Feld und kopiere ihn.')
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = draft.trim()
    if (!session || !room?.guestJoined || !body || busy) return
    const message = pendingMessage.current?.body === body ? pendingMessage.current : { id: randomHex(16), body }
    pendingMessage.current = message
    setBusy(true)
    setNotice('')
    try {
      await requestRoom('send', { credential: session.credential, message_id: message.id, message_body: body })
      pendingMessage.current = null
      setDraft(current => current.trim() === body ? '' : current)
      setNotice('Nachricht gesendet.')
    } catch {
      setNotice('Die Nachricht konnte nicht gesendet werden. Dein Text bleibt im Feld.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="shared-match" aria-labelledby="shared-match-title">
      <header className="shared-match-header">
        {onClose && <button className="btn plain compact" type="button" onClick={onClose}><ArrowLeft size={16} /> Zurück</button>}
        <LockKeyhole size={22} aria-hidden="true" />
        <h1 id="shared-match-title">{room?.title ?? 'Privates Testmatch'}</h1>
      </header>

      {!hasConnection && <p>Für dieses Testmatch ist in dieser Vorschau keine Supabase-Verbindung eingerichtet.</p>}

      {hasConnection && !session && <form className="shared-match-panel shared-match-form" onSubmit={openHost}>
        <p>Öffne den Raum mit dem Host-Schlüssel oder nutze den Einladungslink auf dem zweiten Gerät.</p>
        <label>Host-Schlüssel<input type="password" value={password} autoComplete="off" maxLength={66} onChange={event => setPassword(event.target.value)} /></label>
        <button className="btn primary" type="submit" disabled={!password.trim()}>Match öffnen</button>
      </form>}

      {session && !room && !error && <p role="status">Match wird verbunden …</p>}
      {error && <p className="shared-match-error" role="alert">{error}</p>}

      {room && <>
        <div className="shared-match-panel shared-match-details">
          <div><CalendarDays size={17} /><time dateTime={room.startsAt}>{matchDate.format(new Date(room.startsAt))} Uhr</time></div>
          <div><MapPin size={17} />{room.venue}</div>
          <div><UserRoundCheck size={17} />{room.guestJoined ? 'Der Gast ist beigetreten.' : 'Wartet auf den Gast.'}</div>
        </div>

        {room.role === 'host' && !room.guestJoined && <div className="shared-match-panel shared-match-form">
          <h2>Einladung</h2>
          <p>Öffne den Link auf einem zweiten Gerät. Eine neue Einladung ersetzt die bisherige.</p>
          <button className="btn secondary" type="button" disabled={busy} onClick={issueInvite}>{guestLink ? 'Neue Einladung erstellen' : 'Einladung erstellen'}</button>
          {guestLink && <div className="shared-match-link"><input aria-label="Privater Einladungslink" value={guestLink} onFocus={event => event.currentTarget.select()} readOnly /><button className="btn secondary" type="button" onClick={copyInvite}><Clipboard size={16} /> Kopieren</button></div>}
        </div>}

        {room.guestJoined && <section className="shared-match-panel shared-match-chat" aria-labelledby="shared-match-chat-title">
          <h2 id="shared-match-chat-title"><MessageCircle size={18} /> Chat</h2>
          <div className="shared-match-messages" role="log" aria-label="Nachrichten zum Match" aria-live="polite">
            {room.messages.map(message => <article key={message.id} data-own={message.sender === room.role || undefined}>
              <span>{message.sender === 'host' ? 'Host' : 'Gast'} · <time dateTime={message.sentAt}>{chatTime.format(new Date(message.sentAt))}</time></span>
              <p>{message.body}</p>
            </article>)}
            {!room.messages.length && <p className="shared-match-empty">Schreib die erste Nachricht.</p>}
          </div>
          <form className="shared-match-send" onSubmit={send}>
            <label className="sr-only" htmlFor="shared-match-message">Nachricht</label><input id="shared-match-message" placeholder="Nachricht …" maxLength={300} value={draft} onChange={event => setDraft(event.target.value)} />
            <button className="btn primary" type="submit" aria-label="Nachricht senden" disabled={busy || !draft.trim()}><Send size={17} /></button>
          </form>
        </section>}
        <button className="btn plain compact shared-match-leave" type="button" disabled={busy} onClick={leaveRoom}>Zugang auf diesem Gerät vergessen</button>
      </>}
      {notice && <p className="shared-match-notice" role="status">{notice}</p>}
    </section>
  )
}
