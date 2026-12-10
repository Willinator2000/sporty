import type { Participation, Round } from '../pilot/src/data'

export type SharedRound = Pick<Round, 'id' | 'startsAt' | 'venue' | 'openSpots' | 'state'> & {
  title: string
  upcoming: boolean
  isHost: boolean
  myStatus: Participation['status'] | null
}

export type CommunityViewer = { id: string; name: string }
export type CommunityProfilePage = {
  profile: CommunityViewer & { showcase: string[] }
  posts: SharedPost[]
}

export function communityProfilePath(id: string) {
  return '/?profil=' + encodeURIComponent(id)
}
export type SharedPostKind = 'text' | 'question' | 'invitation' | 'photo'

export type SharedPost = {
  id: string
  sport: string
  kind: SharedPostKind
  text: string
  author: string
  authorId: string
  createdAt: string
  likes: number
  liked: boolean
  commentCount: number
  own: boolean
  mediaUrl?: string
  round?: SharedRound
}

export type SharedComment = {
  id: string
  postId: string
  author: string
  authorId: string
  text: string
  createdAt: string
  own: boolean
}

export type SharedCommentsResponse = {
  comments: SharedComment[]
  commentCount: number
  viewer: CommunityViewer | null
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: Record<string, unknown>
  signal?: AbortSignal
}

export class CommunityError extends Error {
  constructor(message: string, public readonly status: number) { super(message) }
}

export async function communityRequest<T>(path: string, { method = 'GET', body, signal }: RequestOptions = {}): Promise<T> {
  const response = await fetch('/api/community' + path, {
    method,
    signal,
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const payload = await response.json().catch(() => undefined)
  if (!response.ok || !payload) {
    throw new CommunityError(typeof payload?.error === 'string' ? payload.error : 'Die Community ist gerade nicht erreichbar.', response.status)
  }
  return payload as T
}

export async function saveCommunityProfile(name: string) {
  const { viewer } = await communityRequest<{ viewer: CommunityViewer }>('/profile', {
    method: 'POST', body: { name },
  })
  return viewer
}

export function communityFeedPath(sports: string[]) {
  if (sports.length > 24) return '/feed'
  const query = new URLSearchParams()
  for (const sport of new Set(sports)) query.append('sport', sport)
  return query.size ? '/feed?' + query : '/feed'
}

const imageLimit = 12 * 1024 * 1024
const encodedImageLimit = 460_800

export function validCommunityImage(file: File) {
  return file.type.startsWith('image/') && file.size <= imageLimit
}

async function openImage(url: string) {
  const image = new Image()
  image.src = url
  try {
    await image.decode()
  } catch {
    throw new Error('Das Foto lässt sich nicht öffnen. Wähle eine JPEG-, PNG- oder WebP-Datei.')
  }
  return image
}

export async function encodeCommunityImage(file: File) {
  if (!validCommunityImage(file)) throw new Error('Wähle ein Foto bis 12 MB.')
  const url = URL.createObjectURL(file)
  try {
    const image = await openImage(url)
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    const largestSide = Math.max(image.naturalWidth, image.naturalHeight)
    if (!context || !largestSide) throw new Error('Das Foto lässt sich auf diesem Gerät nicht vorbereiten.')

    for (const size of [1180, 900, 640]) {
      const ratio = Math.min(1, size / largestSide)
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const encoded = canvas.toDataURL('image/jpeg', 0.76)
      if (encoded.startsWith('data:image/jpeg;base64,') &&
          encoded.length <= encodedImageLimit + 'data:image/jpeg;base64,'.length) return encoded
    }
    throw new Error('Das Foto ist zu groß. Wähle ein kleineres Foto.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
