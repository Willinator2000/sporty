const button = document.getElementById('beta-invite-link')
const status = document.getElementById('beta-copy-status')

if (button instanceof HTMLButtonElement) {
  button.addEventListener('click', async () => {
    const link = button.dataset.link || button.textContent?.trim() || ''
    if (!link) return
    let copied = false
    try {
      await navigator.clipboard.writeText(link)
      copied = true
    } catch {
      const area = document.createElement('textarea')
      area.value = link
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.append(area)
      area.select()
      copied = document.execCommand('copy')
      area.remove()
    }
    if (status) {
      status.textContent = copied ? 'Link kopiert!' : 'Bitte den Link manuell markieren und kopieren.'
    }
  })
}
