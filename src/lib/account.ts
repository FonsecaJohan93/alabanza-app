/**
 * Cuentas: correo para recuperar la contraseña. Código puro (cliente y servidor).
 */

/** Correo en minúsculas si parece válido; null si no. */
export function cleanEmail(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const e = v.trim().toLowerCase()
  return e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null
}

/** "johan@gmail.com" → "jo•••@gmail.com", para decir a dónde se mandó sin mostrarlo entero. */
export function maskEmail(e: string): string {
  const [user, domain] = e.split('@')
  if (!domain) return e
  return `${user.slice(0, Math.min(2, user.length))}•••@${domain}`
}

/** Cuánto dura el enlace para cambiar la contraseña. */
export const RESET_BY_EMAIL_MS = 60 * 60_000
export const RESET_BY_DIRECTOR_MS = 24 * 60 * 60_000

// ---- Entrar con Google

/** Usuario para una cuenta nueva de Google: "Ana.Batería+x@gmail.com" → "ana.bateria" (ana.bateria2… si ya existe). */
export function usernameFromEmail(email: string, taken: (u: string) => boolean): string {
  let base = (email.split('@')[0] ?? '')
    .toLowerCase()
    .replace(/\+.*/, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 17)
  if (base.length < 3) base = (base + 'equipo').slice(0, 17)
  if (!taken(base)) return base
  for (let i = 2; ; i++) if (!taken(base + i)) return base + i
}

export interface GoogleClaims {
  /** Id fijo de la cuenta de Google (no cambia aunque cambie el correo). */
  sub: string
  email: string
  name: string
}

/** Revisa lo que dice el token de Google (la firma se revisa aparte, en el servidor). */
export function checkGoogleClaims(p: Record<string, unknown>, clientId: string, now = Date.now()): GoogleClaims | null {
  if (p.iss !== 'accounts.google.com' && p.iss !== 'https://accounts.google.com') return null
  if (!clientId || p.aud !== clientId) return null
  if (typeof p.exp !== 'number' || p.exp * 1000 < now) return null
  if (p.email_verified !== true && p.email_verified !== 'true') return null
  const email = cleanEmail(p.email)
  if (!email || typeof p.sub !== 'string' || !p.sub) return null
  const name = typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 40) : email.split('@')[0]
  return { sub: p.sub, email, name }
}
