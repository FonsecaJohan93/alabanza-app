import type { Config, Context } from '@netlify/functions'
import { randomBytes } from 'node:crypto'
import { chatStore, json, updateJSON, userFromRequest, users, type UserRecord } from '../lib/auth.mts'
import { chatSince, cleanChatText, pushChat, type ChatMessage } from '../../src/lib/chat.ts'

// Chat del equipo: un solo muro. Quien tiene el chat abierto pregunta cada
// pocos segundos por lo nuevo (?since=). Borrar: el autor o Dirección.

interface Feed {
  messages: ChatMessage[]
  /** Ids borrados hace poco, para quitarlos también de las pantallas abiertas. */
  removed: string[]
}
const EMPTY: Feed = { messages: [], removed: [] }

export default async (req: Request, context: Context) => {
  const username = userFromRequest(req)
  if (!username) return json({ error: 'Sesión vencida, vuelve a entrar' }, 401)
  const store = chatStore()

  if (req.method === 'GET') {
    const since = Number(new URL(req.url).searchParams.get('since')) || 0
    const feed = ((await store.get('feed', { type: 'json' })) as Feed | null) ?? EMPTY
    return json({ messages: chatSince(feed.messages, since), removed: feed.removed, now: Date.now() })
  }

  const me = (await users().get(username, { type: 'json' })) as UserRecord | null
  if (!me) return json({ error: 'Usuario no encontrado' }, 404)

  if (req.method === 'POST') {
    const text = cleanChatText((await req.json().catch(() => ({}))).text)
    if (!text) return json({ error: 'Escribe el mensaje' }, 400)
    const msg: ChatMessage = { id: randomBytes(6).toString('hex'), text, by: username, name: me.name ?? username, at: Date.now() }
    await updateJSON<Feed>(store, 'feed', (f) => ({ ...(f ?? EMPTY), messages: pushChat((f ?? EMPTY).messages, msg) }))
    await store.setJSON('last', { at: msg.at, by: username })
    return json({ message: msg }, 201)
  }

  if (req.method === 'DELETE' && context.params.id) {
    const id = context.params.id
    const feed = ((await store.get('feed', { type: 'json' })) as Feed | null) ?? EMPTY
    const msg = feed.messages.find((m) => m.id === id)
    if (!msg) return new Response(null, { status: 204 })
    if (msg.by !== username && !me.roles?.includes('direccion')) return json({ error: 'Solo quien lo escribió (o Dirección) lo puede borrar' }, 403)
    await updateJSON<Feed>(store, 'feed', (f) => {
      const cur = f ?? EMPTY
      return { messages: cur.messages.filter((m) => m.id !== id), removed: [...cur.removed, id].slice(-50) }
    })
    return new Response(null, { status: 204 })
  }

  return json({ error: 'Método no permitido' }, 405)
}

export const config: Config = { path: ['/api/chat', '/api/chat/:id'] }
