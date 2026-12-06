import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import * as api from '../lib/api'
import { chatTime, CHAT_MAX_LEN, type ChatMessage } from '../lib/chat'
import { markChatSeen, usePresence } from '../lib/presence'
import { useMe, useSession } from '../lib/store'
import { ErrorBox, Header } from '../components/ui'

const POLL_MS = 4000

/** Los mensajes del chat: carga los últimos y pregunta cada pocos segundos por lo nuevo. */
function useChat() {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const since = useRef(0)

  const merge = (incoming: ChatMessage[], removed: string[] = []) =>
    setMessages((cur) => {
      const byId = new Map((cur ?? []).map((m) => [m.id, m]))
      for (const m of incoming) byId.set(m.id, m)
      for (const id of removed) byId.delete(id)
      const list = [...byId.values()].sort((a, b) => a.at - b.at)
      const last = list[list.length - 1]
      if (last) since.current = Math.max(since.current, last.at)
      return list
    })

  // Lo que se ve aquí cuenta como leído (quita el punto rojo)
  const last = messages?.[messages.length - 1]
  useEffect(() => {
    if (last) markChatSeen({ at: last.at, by: last.by })
  }, [last])

  useEffect(() => {
    let alive = true
    const poll = () => {
      if (document.visibilityState !== 'visible') return
      api
        .fetchChat(since.current)
        .then((r) => alive && (merge(r.messages, r.removed), setError(null)))
        .catch((e) => alive && setError((e as Error).message))
    }
    poll()
    const t = window.setInterval(poll, POLL_MS)
    document.addEventListener('visibilitychange', poll)
    return () => {
      alive = false
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [])

  return {
    messages,
    error,
    send: async (text: string) => merge([await api.sendChat(text)]),
    remove: async (id: string) => {
      await api.deleteChat(id)
      merge([], [id])
    },
  }
}

/** Los enlaces (YouTube, Cifra Club…) se pueden tocar. */
function Linked({ text }: { text: string }) {
  const parts: ReactNode[] = text.split(/(https?:\/\/[^\s]+)/g).map((p, i) =>
    i % 2 ? (
      <a key={i} href={p} target="_blank" rel="noreferrer" className="break-all underline">
        {p}
      </a>
    ) : (
      p
    ),
  )
  return <>{parts}</>
}

export default function Chat() {
  const session = useSession()
  const { isDirector } = useMe()
  const { online } = usePresence()
  const { messages, error, send, remove } = useChat()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const count = messages?.length ?? 0
  const first = useRef(true)

  // Bajar al último: siempre al abrir y al mandar; con mensajes de otros, solo si ya estaba abajo
  useLayoutEffect(() => {
    if (!count) return
    const nearBottom = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 250
    if (first.current || nearBottom) bottom.current?.scrollIntoView({ block: 'end' })
    first.current = false
  }, [count])

  // El cuadro crece con el texto (hasta 5 líneas)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight + 2, 140)}px`
    el.style.overflowY = el.scrollHeight > 140 ? 'auto' : 'hidden'
  }, [text])

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true)
    setSendError(null)
    try {
      await send(text)
      setText('')
      requestAnimationFrame(() => bottom.current?.scrollIntoView({ block: 'end' }))
    } catch (err) {
      setSendError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const others = online.filter((p) => p.username !== session?.username)

  return (
    <div className="flex min-h-dvh flex-col">
      <Header title="Chat del equipo" />
      <div className="border-b border-line bg-panel px-4 py-2 text-sm">
        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          {others.length ? `En línea: ${others.map((p) => p.name.split(' ')[0]).join(', ')} y tú` : 'Por ahora solo tú en línea'}
        </span>
      </div>

      <div className="flex-1 space-y-1 px-4 pt-4 pb-4">
        {error && !messages && <ErrorBox>{error}</ErrorBox>}
        {!messages ? (
          <p className="py-10 text-center text-slate-500">Cargando…</p>
        ) : !messages.length ? (
          <p className="py-10 text-center text-slate-500">Todavía no hay mensajes. ¡Escribe el primero!</p>
        ) : (
          messages.map((m, i) => {
            const mine = m.by === session?.username
            const prev = messages[i - 1]
            const head = !prev || prev.by !== m.by || m.at - prev.at > 5 * 60_000
            return (
              <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${head ? 'pt-3' : ''}`}>
                {head && (
                  <p className="mb-1 px-1 text-xs text-slate-500">
                    {!mine && <b className="font-semibold text-slate-700">{m.name} · </b>}
                    {chatTime(m.at)}
                  </p>
                )}
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 break-words whitespace-pre-wrap md:landscape:max-w-[70%] ${
                    mine ? 'rounded-br-md bg-accent text-white' : 'rounded-bl-md bg-panel text-slate-900'
                  }`}
                >
                  <Linked text={m.text} />
                </div>
                {(mine || isDirector) && (
                  <button
                    onClick={() => confirm('¿Borrar este mensaje para todos?') && void remove(m.id).catch((e) => alert((e as Error).message))}
                    className="px-1 pt-0.5 text-[11px] text-slate-400 active:text-red-600"
                  >
                    Borrar
                  </button>
                )}
              </div>
            )
          })
        )}
        <div ref={bottom} />
      </div>

      <form onSubmit={submit} className="pb-safe sticky bottom-0 border-t border-line bg-ink/95 px-3 pt-2 backdrop-blur">
        {sendError && (
          <div className="mb-2">
            <ErrorBox>{sendError}</ErrorBox>
          </div>
        )}
        <div className="flex items-end gap-2 pb-2">
          <textarea
            ref={box}
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, CHAT_MAX_LEN))}
            onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && void submit()}
            rows={1}
            placeholder="Escribe al equipo…"
            className="min-h-11 flex-1 resize-none rounded-2xl border border-line bg-white px-4 py-2.5 text-base outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            className="h-11 shrink-0 rounded-full bg-accent px-4 font-semibold text-white disabled:opacity-40"
          >
            {busy ? '…' : 'Enviar'}
          </button>
        </div>
      </form>
    </div>
  )
}
