/**
 * Chat del equipo (un solo muro que todos ven) y quién está en línea.
 * Código puro: lo usan el cliente y las funciones del servidor.
 */
export interface ChatMessage {
  id: string
  text: string
  /** Usuario de quien lo escribió (para saber si es mío). */
  by: string
  name: string
  at: number
}

export const CHAT_MAX_LEN = 1000
/** Mensajes que se guardan (los más viejos se van). */
export const CHAT_KEEP = 300
/** Los que se cargan al abrir el chat. */
export const CHAT_FIRST = 100

/** Texto del mensaje: sin espacios de sobra ni más de una línea en blanco seguida. */
export function cleanChatText(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, CHAT_MAX_LEN)
  return t || null
}

export const pushChat = (list: ChatMessage[], msg: ChatMessage) => [...list, msg].slice(-CHAT_KEEP)

/** Lo nuevo después de `since`; al abrir (since = 0), los últimos CHAT_FIRST. */
export const chatSince = (list: ChatMessage[], since: number) => (since ? list.filter((m) => m.at > since) : list.slice(-CHAT_FIRST))

// ---- En línea

/** Cada cuánto avisa el teléfono "sigo aquí" (con la app a la vista). */
export const HEARTBEAT_MS = 60_000
/** Se cuenta en línea si avisó hace menos de esto. */
export const ONLINE_MS = 2.5 * 60_000

export type Presence = Record<string, { name: string; at: number }>

export interface OnlinePerson {
  username: string
  name: string
}

/** Marca a alguien en línea y olvida a quien no aparece hace un día. */
export function touchPresence(p: Presence, username: string, name: string, now: number): Presence {
  const out: Presence = {}
  for (const [u, v] of Object.entries(p)) if (now - v.at < 86_400_000) out[u] = v
  out[username] = { name, at: now }
  return out
}

export function onlineNow(p: Presence, now: number): OnlinePerson[] {
  return Object.entries(p)
    .filter(([, v]) => now - v.at < ONLINE_MS)
    .map(([username, v]) => ({ username, name: v.name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }))
}

/** "10:32", "ayer 18:05" o "3 dic 18:05". */
export function chatTime(at: number, now = Date.now()): string {
  const d = new Date(at)
  const hm = d.toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' })
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day(new Date(now)) - day(d)) / 86_400_000)
  if (diff === 0) return hm
  if (diff === 1) return `ayer ${hm}`
  return `${d.toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '')} ${hm}`
}
