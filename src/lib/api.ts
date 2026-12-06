import type { LiveMessage } from './live'
import type { ChatMessage, OnlinePerson } from './chat'
import type { Service, ServiceItem, Song, SongDraft } from '../types'
import type { ImportedSong, SearchResult } from './importers'
import type { Personal, PersonalSong } from './personal'
import type { LibraryRhythm } from './rhythm'
import type { Assignment, Member, Prefs, Role } from './team'

export interface Session {
  username: string
  name: string
  token: string
}

const SESSION_KEY = 'alabanza:session'

export function loadSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null')
  } catch {
    return null
  }
}

export function saveSession(s: Session | null): void {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    /* modo privado: la sesión dura lo que la pestaña */
  }
}

export class ApiError extends Error {
  status: number
  body: Record<string, unknown>
  constructor(message: string, status: number, body: Record<string, unknown>) {
    super(message)
    this.status = status
    this.body = body
  }
}

let onUnauthorized: () => void = () => {}
export const setUnauthorizedHandler = (fn: () => void) => (onUnauthorized = fn)

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = loadSession()?.token
  let res: Response
  try {
    res = await fetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    })
  } catch {
    throw new ApiError('Sin conexión', 0, {})
  }
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => ({}))
  if (res.status === 401 && token) onUnauthorized()
  if (!res.ok) throw new ApiError(body.error ?? 'Error de conexión', res.status, body)
  return body as T
}

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export const login = (username: string, password: string) => call<Session>('/api/login', post({ username, password }))

export const register = (username: string, password: string, name: string, invite: string, email: string) =>
  call<Session>('/api/register', post({ username, password, name, invite, email }))

/** Id de cliente de Google ('' = entrar con Google no está activado). */
export const googleClientId = () => call<{ clientId: string }>('/api/google').then((r) => r.clientId)

export const googleLogin = (credential: string) => call<Session & { isNew?: boolean }>('/api/google', post({ credential }))

/** Manda al correo de la cuenta el enlace para cambiar la contraseña (y el usuario). */
export const forgotPassword = (who: string) => call<{ sentTo: string }>('/api/forgot', post({ who }))

export const resetPassword = (username: string, token: string, password: string) => call<Session>('/api/reset', post({ username, token, password }))

/** Dirección: enlace de 24 h para que alguien sin correo cambie su contraseña. */
export const resetLinkFor = (username: string) =>
  call<{ link: string }>(`/api/reset-link/${encodeURIComponent(username)}`, { method: 'POST' }).then((r) => r.link)

export const saveEmail = (email: string) =>
  call<{ member: Member }>('/api/users/me', { method: 'PUT', body: JSON.stringify({ email }) }).then((r) => r.member)

export const fetchSongs = () => call<{ songs: Song[] }>('/api/songs').then((r) => r.songs)

export const createSong = (draft: SongDraft) => call<{ song: Song }>('/api/songs', post(draft)).then((r) => r.song)

export const updateSong = (id: string, draft: SongDraft, baseUpdatedAt: string) =>
  call<{ song: Song }>(`/api/songs/${id}`, { method: 'PUT', body: JSON.stringify({ ...draft, baseUpdatedAt }) }).then((r) => r.song)

export const deleteSong = (id: string) => call<void>(`/api/songs/${id}`, { method: 'DELETE' })

export const importFromUrl = (url: string) => call<{ song: ImportedSong }>('/api/import', post({ url })).then((r) => r.song)

export const fetchService = (date: string) =>
  call<{ service: Service | null }>(`/api/services/${date}`).then((r) => r.service)

export const saveService = (date: string, items: ServiceItem[], team: Assignment[] | undefined, baseUpdatedAt?: string) =>
  call<{ service: Service }>(`/api/services/${date}`, { method: 'PUT', body: JSON.stringify({ items, team, baseUpdatedAt }) }).then(
    (r) => r.service,
  )

export const fetchMembers = () => call<{ members: Member[] }>('/api/users').then((r) => r.members)

export const saveProfile = (name: string, roles: Role[] | undefined, prefs?: Prefs) =>
  call<{ member: Member }>('/api/users/me', { method: 'PUT', body: JSON.stringify({ name, roles, prefs }) }).then((r) => r.member)

export const searchOnline = (q: string) => call<{ results: SearchResult[] }>(`/api/search?q=${encodeURIComponent(q)}`).then((r) => r.results)

export const fetchPersonal = () => call<{ personal: Personal }>('/api/personal').then((r) => r.personal)

export const savePersonalSong = (songId: string, data: PersonalSong) =>
  call<{ song: PersonalSong }>(`/api/personal/${songId}`, { method: 'PUT', body: JSON.stringify(data) }).then((r) => r.song)

export const fetchServices = () => call<{ services: Service[] }>('/api/services').then((r) => r.services)

export type RhythmDraft = Pick<LibraryRhythm, 'name' | 'meter' | 'bpm' | 'pattern'>
export const fetchRhythms = () => call<{ rhythms: LibraryRhythm[] }>('/api/rhythms').then((r) => r.rhythms)
export const saveRhythmApi = (draft: RhythmDraft, id?: string) =>
  call<{ rhythm: LibraryRhythm }>(id ? `/api/rhythms/${id}` : '/api/rhythms', { method: id ? 'PUT' : 'POST', body: JSON.stringify(draft) }).then((r) => r.rhythm)
export const deleteRhythmApi = (id: string) => call<void>(`/api/rhythms/${id}`, { method: 'DELETE' })

/** Dirección cambia los instrumentos de otra persona. */
export const saveMemberRoles = (username: string, roles: Role[]) =>
  call<{ member: Member }>(`/api/users/${username}`, { method: 'PUT', body: JSON.stringify({ roles }) }).then((r) => r.member)

export const fetchLive = (date: string, since: number) =>
  call<{ messages: LiveMessage[]; now: number }>(`/api/live/${date}?since=${since}`)

export const sendLive = (date: string, text: string, song?: string) =>
  call<{ message: LiveMessage }>(`/api/live/${date}`, { method: 'POST', body: JSON.stringify({ text, song }) }).then((r) => r.message)

// ---- Chat del equipo y quién está en línea

export const fetchChat = (since: number) => call<{ messages: ChatMessage[]; removed: string[]; now: number }>(`/api/chat?since=${since}`)
export const sendChat = (text: string) => call<{ message: ChatMessage }>('/api/chat', post({ text })).then((r) => r.message)
export const deleteChat = (id: string) => call<void>(`/api/chat/${encodeURIComponent(id)}`, { method: 'DELETE' })
export const heartbeat = () => call<{ online: OnlinePerson[]; last: { at: number; by: string } | null }>('/api/presence', { method: 'POST' })
