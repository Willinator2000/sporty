import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, MessageCircle, Send } from 'lucide-react'
import { errorMessage, useResource } from '../pilot/src/data'
import { communityRequest, saveCommunityProfile, type CommunityViewer } from './communityApi'

export type MessagePeer = { id: string; name: string }

type Message = {
  id: string
  text: string
  createdAt: string
  own: boolean
}

type Thread = { viewer: CommunityViewer | null; peer: MessagePeer; messages: Message[] }
type Conversation = MessagePeer & Omit<Message, 'id'>
type InboxData = { viewer: CommunityViewer | null; conversations: Conversation[] }

const time = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join('').toLocaleUpperCase('de-DE')
}

function SharedThread({ target, onBack, onSent }: {
  target: MessagePeer
  onBack: (blocked?: boolean) => void
  onSent: () => void
}) {
  const { data, error, loading, refresh } = useResource<Thread>('/community/messages?' + new URLSearchParams({ with: target.id }), 10000)
  const [draft, setDraft] = useState('')
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState('')
  const [blocking, setBlocking] = useState(false)
  const [lastSent, setLastSent] = useState<Message | null>(null)
  const messages = data?.messages ?? []
  const visibleMessages = lastSent && !messages.some(message => message.id === lastSent.id)
    ? [...messages, lastSent] : messages
  const history = useRef<HTMLDivElement>(null)
  const peerId = data?.peer.id
  const sentId = lastSent?.id
  useEffect(() => {
    if (history.current) history.current.scrollTop = history.current.scrollHeight
  }, [peerId, sentId])

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !draft.trim() || !data?.viewer) return
    setPending(true)
    setFailure('')
    try {
      const { message } = await communityRequest<{ message: Message }>('/messages', {
        method: 'POST', body: { recipientId: target.id, text: draft.trim() },
      })
      setLastSent(message)
      setDraft('')
      onSent()
      await refresh()
    } catch (reason) {
      setFailure(errorMessage(reason))
    } finally {
      setPending(false)
    }
  }

  async function createProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || name.trim().length < 2) return
    setPending(true)
    setFailure('')
    try {
      await saveCommunityProfile(name.trim())
      await refresh()
    } catch (reason) {
      setFailure(errorMessage(reason))
    } finally {
      setPending(false)
    }
  }

  async function blockPeer() {
    if (pending || !data?.viewer) return
    setPending(true)
    setFailure('')
    try {
      await communityRequest('/blocks', { method: 'POST', body: { profileId: target.id, blocked: true } })
      onBack(true)
    } catch (reason) {
      setFailure(errorMessage(reason))
    } finally {
      setPending(false)
    }
  }

  return <div className="shared-inbox">
    <header className="shared-inbox-peer">
      <button className="icon-button" type="button" aria-label="Alle Gespräche" onClick={() => onBack()}><ArrowLeft size={18} /></button>
      <span className="shared-inbox-avatar" aria-hidden="true">{initials(data?.peer.name ?? target.name)}</span>
      <strong>{data?.peer.name ?? target.name}</strong>
    </header>
    {loading && <p className="shared-inbox-note" role="status">Gespräch wird geladen …</p>}
    {error && <div className="shared-inbox-note"><p role="alert">{error}</p><button className="btn plain compact" onClick={() => void refresh()}>Erneut versuchen</button></div>}
    {data && <div className="shared-inbox-history" ref={history} role="log" aria-label="Nachrichtenverlauf">
      {visibleMessages.length === 0 && <p className="shared-inbox-note">Beginne das Gespräch mit einer Nachricht.</p>}
      {visibleMessages.map((message) => <div key={message.id} className="shared-inbox-message" data-own={message.own}>
        <p>{message.text}</p><time dateTime={message.createdAt}>{time.format(new Date(message.createdAt))}</time>
      </div>)}
    </div>}
    {failure && <p className="shared-inbox-note" role="alert">{failure}</p>}
    {data && (data.viewer ? <form className="chat-compose shared-chat-compose" aria-busy={pending} onSubmit={(event) => void send(event)}>
      <label htmlFor="shared-chat-message" className="sr-only">Nachricht schreiben</label>
      <input id="shared-chat-message" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Nachricht schreiben …" maxLength={1000} readOnly={pending} />
      <button type="submit" className="btn primary" disabled={pending || !draft.trim()}>
        <Send size={17} aria-hidden="true" /> {pending ? 'Sendet …' : 'Senden'}
      </button>
    </form> : <form className="shared-inbox-name" onSubmit={(event) => void createProfile(event)}>
      <label htmlFor="shared-chat-name">Wähle einen öffentlichen Namen</label>
      <div className="chat-compose">
        <input id="shared-chat-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} autoComplete="nickname" disabled={pending} required />
        <button className="btn primary" disabled={pending || name.trim().length < 2}>Speichern</button>
      </div>
    </form>)}
    {data?.viewer && <div className="shared-inbox-tools">
      {blocking ? <>
        <p>Dieses Profil kann dir nach dem Blockieren keine Nachrichten senden.</p>
        <button type="button" className="btn danger compact" disabled={pending} onClick={() => void blockPeer()}>Profil blockieren</button>
        <button type="button" className="btn plain compact" disabled={pending} onClick={() => setBlocking(false)}>Abbrechen</button>
      </> : <button type="button" className="btn plain compact" onClick={() => setBlocking(true)}>Blockieren</button>}
    </div>}
  </div>
}

function BlockedProfiles() {
  const { data, error, loading, refresh } = useResource<{ blocked: MessagePeer[] }>('/community/blocks')
  const [pending, setPending] = useState('')
  const [failure, setFailure] = useState('')

  async function unblock(peer: MessagePeer) {
    setPending(peer.id)
    setFailure('')
    try {
      await communityRequest('/blocks', { method: 'POST', body: { profileId: peer.id, blocked: false } })
      await refresh()
    } catch (reason) {
      setFailure(errorMessage(reason))
    } finally {
      setPending('')
    }
  }

  return <div className="shared-inbox-blocks">
    {loading && <p role="status">Liste wird geladen …</p>}
    {(error || failure) && <p role="alert">{error || failure}</p>}
    {data?.blocked.length === 0 && <p>Du hast keine Profile blockiert.</p>}
    {data?.blocked.map((peer) => <div key={peer.id}>
      <strong>{peer.name}</strong>
      <button type="button" className="btn secondary compact" disabled={Boolean(pending)} onClick={() => void unblock(peer)}>Entblocken</button>
    </div>)}
  </div>
}

export function SharedInbox({ target, onTarget }: { target: MessagePeer | null; onTarget: (target: MessagePeer | null) => void }) {
  const { data, loading, error, refresh } = useResource<InboxData>('/community/messages', target ? 0 : 10000)
  const [showBlocks, setShowBlocks] = useState(false)

  return <div className="shared-inbox-layout" data-thread-active={Boolean(target)}>
    <section className="shared-inbox shared-inbox-sidebar" aria-label="Gespräche">
      {data?.viewer && <button type="button" className="btn plain compact shared-inbox-block-toggle" aria-expanded={showBlocks} onClick={() => {
        if (showBlocks) void refresh()
        setShowBlocks(!showBlocks)
      }}>{showBlocks ? 'Zurück zu Gesprächen' : 'Blockierte Profile'}</button>}
      {showBlocks ? <BlockedProfiles /> : <>
        {loading && <p className="shared-inbox-note" role="status">Gespräche werden geladen …</p>}
        {error && <div className="shared-inbox-note"><p role="alert">{error}</p><button className="btn plain compact" onClick={() => void refresh()}>Erneut versuchen</button></div>}
        {data && (data.conversations.length ? <ul className="shared-inbox-list">
          {data.conversations.map((conversation) => <li key={conversation.id}>
            <button type="button" aria-current={target?.id === conversation.id ? true : undefined} onClick={() => onTarget(conversation)}>
              <span className="shared-inbox-avatar" aria-hidden="true">{initials(conversation.name)}</span>
              <span><strong>{conversation.name}</strong><small>{conversation.own ? 'Du · ' : ''}{conversation.text}</small></span>
              <time dateTime={conversation.createdAt}>{time.format(new Date(conversation.createdAt))}</time>
            </button>
          </li>)}
        </ul> : <div className="shared-inbox-empty">
          <MessageCircle size={25} aria-hidden="true" />
          <strong>Dein Postfach ist leer</strong>
          <p>Du kannst eine Person direkt unter ihrem Beitrag anschreiben.</p>
        </div>)}
      </>}
    </section>
    <div className="shared-inbox-detail">
      {target ? <SharedThread key={target.id} target={target} onSent={() => void refresh()} onBack={(blocked) => {
        if (blocked) setShowBlocks(true)
        onTarget(null)
        void refresh()
      }} /> : <div className="shared-inbox-select">
        <MessageCircle size={27} aria-hidden="true" />
        <p>Wähle ein Gespräch aus.</p>
      </div>}
    </div>
  </div>
}
