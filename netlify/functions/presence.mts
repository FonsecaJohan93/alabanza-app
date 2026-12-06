import type { Config } from '@netlify/functions'
import { chatStore, json, updateJSON, userFromRequest, users, type UserRecord } from '../lib/auth.mts'
import { onlineNow, touchPresence, type Presence } from '../../src/lib/chat.ts'

// "Sigo aquí": cada teléfono con la app a la vista avisa cada minuto.
// Responde quién está en línea y cuándo fue el último mensaje del chat (para el punto de no leídos).

export default async (req: Request) => {
  const username = userFromRequest(req)
  if (!username) return json({ error: 'Sesión vencida, vuelve a entrar' }, 401)
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)
  const store = chatStore()
  const me = (await users().get(username, { type: 'json' })) as UserRecord | null
  const now = Date.now()
  const [presence, last] = await Promise.all([
    updateJSON<Presence>(store, 'now', (p) => touchPresence(p ?? {}, username, me?.name ?? username, now)),
    store.get('last', { type: 'json' }) as Promise<{ at: number; by: string } | null>,
  ])
  return json({ online: onlineNow(presence, now), last })
}

export const config: Config = { path: '/api/presence' }
