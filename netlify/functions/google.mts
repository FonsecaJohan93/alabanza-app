import type { Config } from '@netlify/functions'
import { allUsers, json, makeToken, users, type UserRecord } from '../lib/auth.mts'
import { verifyGoogleToken } from '../lib/google.mts'
import { usernameFromEmail } from '../../src/lib/account.ts'

// Entrar con Google. GET da el id de cliente (vacío = el botón no se muestra).
// POST {credential}: Google confirma quién es; si ya hay cuenta con ese Google o con ese
// correo, entra a esa; si no, se crea una (sin código del equipo, decisión del usuario).
// Después la sesión es la misma de siempre (90 días): Google no se vuelve a usar.

export default async (req: Request) => {
  const clientId = Netlify.env.get('GOOGLE_CLIENT_ID') ?? ''
  if (req.method === 'GET') return json({ clientId })
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)
  if (!clientId) return json({ error: 'Entrar con Google todavía no está activado' }, 503)

  const body = await req.json().catch(() => ({}))
  const g = await verifyGoogleToken(body.credential, clientId).catch(() => null)
  if (!g) return json({ error: 'Google no pudo confirmar tu cuenta. Intenta otra vez.' }, 401)

  const all = await allUsers()
  let rec = all.find((r) => r.google === g.sub) ?? all.find((r) => r.email === g.email)
  let isNew = false
  if (rec && rec.google !== g.sub) {
    rec = { ...rec, google: g.sub }
    await users().setJSON(rec.username, rec)
  } else if (!rec) {
    const taken = new Set(all.map((r) => r.username))
    const username = usernameFromEmail(g.email, (u) => taken.has(u))
    rec = { username, name: g.name, email: g.email, google: g.sub, salt: '', hash: '', createdAt: new Date().toISOString() } satisfies UserRecord
    await users().setJSON(username, rec)
    isNew = true
  }
  return json({ username: rec.username, name: rec.name ?? rec.username, token: makeToken(rec.username), isNew })
}

export const config: Config = { path: '/api/google' }
