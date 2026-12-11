const tokenPattern = /^[0-9a-f]{64}$/

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function json(data, status = 200, cookie) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
  if (cookie) headers['Set-Cookie'] = cookie
  return Response.json(data, { status, headers })
}

export const forbidden = () => new ApiError(403, 'Diese Aktion ist für dieses Gerät nicht verfügbar.')

export function verifyOrigin(request, url) {
  if (request.headers.get('Origin') !== url.origin) throw forbidden()
}

export async function body(request, url, limit = 8192) {
  verifyOrigin(request, url)
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'Die Anfrage muss als JSON gesendet werden.')
  }
  if (!request.body) throw new ApiError(400, 'Die Anfrage ist leer.')
  if (Number(request.headers.get('Content-Length')) > limit) throw new ApiError(413, 'Die Anfrage ist zu groß.')

  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let data = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      throw new ApiError(413, 'Die Anfrage ist zu groß.')
    }
    data += decoder.decode(value, { stream: true })
  }

  let parsed
  try { parsed = JSON.parse(data + decoder.decode()) } catch { throw new ApiError(400, 'Ungültige Anfrage.') }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ApiError(400, 'Ungültige Anfrage.')
  }
  return parsed
}

const bytesToHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

export async function session(request, url, create = false) {
  const secure = url.protocol === 'https:'
  const name = secure ? '__Host-sporty_pilot_session' : 'sporty_pilot_session'
  const key = request.headers.get('Cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(name + '='))?.slice(name.length + 1)
  const existing = key && tokenPattern.test(key)
  if (!existing && !create) return { hash: null }
  const token = existing ? key : bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return {
    hash: bytesToHex(new Uint8Array(digest)),
    cookie: existing ? undefined : `${name}=${token}; Path=/; Max-Age=15552000; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`,
  }
}

export function line(value, label, min, max) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text.length < min || text.length > max || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(text)) {
    throw new ApiError(400, `${label} muss ${min} bis ${max} Zeichen in einer Zeile enthalten.`)
  }
  return text
}
