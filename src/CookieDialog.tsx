import { useEffect, useRef } from 'react'
import { Cookie } from 'lucide-react'
import type { CookieChoice } from './cookiePreferences'

export function CookieDialog({ current, onChoose, onClose }: {
  current: CookieChoice | null
  onChoose: (choice: CookieChoice) => void
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const focused = document.activeElement
    const overflow = document.body.style.overflow
    dialog.showModal()
    titleRef.current?.focus({ preventScroll: true })
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = overflow
      if (focused instanceof HTMLElement && focused.isConnected) focused.focus({ preventScroll: true })
    }
  }, [])

  return <dialog ref={dialogRef} className="cookie-dialog" aria-labelledby="cookie-title" aria-describedby="cookie-description"
    onCancel={(event) => {
      event.preventDefault()
      if (current) onClose()
    }}>
    <div className="cookie-copy">
      <Cookie size={27} strokeWidth={1.7} aria-hidden="true" />
      <h2 id="cookie-title" tabIndex={-1} ref={titleRef}>Deine Cookie-Auswahl</h2>
      <p id="cookie-description">Du kannst Sporty mit oder ohne optionale Cookies nutzen.</p>
      <dl>
        <div>
          <dt>Notwendig</dt>
          <dd>Halten deine Anmeldung oder Gastsitzung aufrecht und speichern deine Cookie-Auswahl.</dd>
        </div>
        <div>
          <dt>Optional</dt>
          <dd>Merken bis zu 30 Tage, ob du zuletzt „Neu“ oder „Gespeichert“ geöffnet hast.</dd>
        </div>
      </dl>
      {current && <p className="cookie-current">Aktuell: {current === 'all' ? 'Alle Cookies erlaubt' : 'Nur notwendige Cookies'}</p>}
      <p className="cookie-note">Du kannst deine Auswahl unter „Profil → Einstellungen“ jederzeit ändern.</p>
    </div>
    <div className="cookie-actions">
      <button className="btn cookie-choice" type="button" onClick={() => onChoose('necessary')}>Nur notwendige Cookies</button>
      <button className="btn cookie-choice" type="button" onClick={() => onChoose('all')}>Alle Cookies erlauben</button>
    </div>
  </dialog>
}
