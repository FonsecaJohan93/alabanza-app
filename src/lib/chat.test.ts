import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chatSince, cleanChatText, onlineNow, pushChat, touchPresence, CHAT_KEEP, ONLINE_MS, type ChatMessage } from './chat.ts'

test('texto del chat', () => {
  assert.equal(cleanChatText('  Hola   equipo  \r\n\r\n\r\n\r\n¿Ensayo?  '), 'Hola equipo\n\n¿Ensayo?')
  assert.equal(cleanChatText('   \n  '), null)
  assert.equal(cleanChatText(5), null)
  assert.equal(cleanChatText('x'.repeat(2000))?.length, 1000)
})

test('chat: guarda los últimos y da lo nuevo', () => {
  const m = (at: number): ChatMessage => ({ id: String(at), text: 't', by: 'a', name: 'A', at })
  let list: ChatMessage[] = []
  for (let i = 1; i <= CHAT_KEEP + 5; i++) list = pushChat(list, m(i))
  assert.equal(list.length, CHAT_KEEP)
  assert.equal(list[0].at, 6)
  assert.deepEqual(chatSince(list, CHAT_KEEP + 3).map((x) => x.at), [CHAT_KEEP + 4, CHAT_KEEP + 5])
  assert.equal(chatSince(list, 0).length, 100)
})

test('en línea', () => {
  const now = 1_000_000_000
  let p = touchPresence({}, 'ana', 'Ana', now - ONLINE_MS - 1)
  p = touchPresence(p, 'luis', 'Luis', now - 1000)
  p = touchPresence(p, 'beto', 'Beto', now)
  assert.deepEqual(onlineNow(p, now).map((x) => x.username), ['beto', 'luis'])
  p = touchPresence({ viejo: { name: 'V', at: now - 90_000_000 } }, 'ana', 'Ana', now)
  assert.deepEqual(Object.keys(p), ['ana'])
})
