import { useSyncExternalStore } from 'react'
import * as api from './api'
import { HEARTBEAT_MS, type OnlinePerson } from './chat'

// Quién está en línea y si hay mensajes nuevos en el chat. Mientras la app está
// a la vista, el teléfono avisa "sigo aquí" cada minuto (una sola petición).

interface State {
  online: OnlinePerson[]
  last: { at: number; by: string } | null
  /** Hasta qué mensaje leí (hora), guardado en el teléfono. */
  seen: number
}

const SEEN_KEY = 'alabanza:chatSeen'
let state: State = { online: [], last: null, seen: Number(localStorage.getItem(SEEN_KEY)) || 0 }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => ((state = { ...state, ...patch }), listeners.forEach((l) => l()))
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l))

async function beat() {
  if (document.visibilityState !== 'visible') return
  try {
    set(await api.heartbeat())
  } catch {
    /* sin conexión: se intenta en el próximo */
  }
}

/** Empieza a avisar (al tener sesión). Devuelve cómo pararlo. */
export function startPresence(): () => void {
  void beat()
  const t = window.setInterval(beat, HEARTBEAT_MS)
  const onVisible = () => document.visibilityState === 'visible' && void beat()
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    window.clearInterval(t)
    document.removeEventListener('visibilitychange', onVisible)
  }
}

/** El chat abierto avisa lo último que vio. */
export function markChatSeen(last: { at: number; by: string }) {
  const patch: Partial<State> = {}
  if (!state.last || last.at > state.last.at) patch.last = last
  if (last.at > state.seen) {
    patch.seen = last.at
    try {
      localStorage.setItem(SEEN_KEY, String(last.at))
    } catch {
      /* modo privado */
    }
  }
  if (Object.keys(patch).length) set(patch)
}

export const usePresence = () => useSyncExternalStore(subscribe, () => state)

/** ¿Hay mensajes de otros que no he visto? */
export function useChatUnread(me: string | undefined): boolean {
  const { last, seen } = usePresence()
  return !!last && last.at > seen && last.by !== me
}
