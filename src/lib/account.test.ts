import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkGoogleClaims, cleanEmail, maskEmail, usernameFromEmail } from './account.ts'

test('correo válido, en minúsculas', () => {
  assert.equal(cleanEmail('  Ana.Bateria@Gmail.COM '), 'ana.bateria@gmail.com')
  assert.equal(cleanEmail('ana@gmail'), null)
  assert.equal(cleanEmail('ana gmail.com'), null)
  assert.equal(cleanEmail(''), null)
  assert.equal(cleanEmail(42), null)
})

test('correo enmascarado', () => {
  assert.equal(maskEmail('johan@gmail.com'), 'jo•••@gmail.com')
  assert.equal(maskEmail('a@x.co'), 'a•••@x.co')
})

test('usuario a partir del correo de Google', () => {
  const none = () => false
  assert.equal(usernameFromEmail('Ana.Batería+iglesia@gmail.com', none), 'ana.bateria')
  assert.equal(usernameFromEmail('jo@gmail.com', none), 'joequipo')
  assert.equal(usernameFromEmail('un.nombre.muy.largo.de.verdad@gmail.com', none), 'un.nombre.muy.lar')
  const taken = new Set(['ana', 'ana2'])
  assert.equal(usernameFromEmail('ana@x.com', (u) => taken.has(u)), 'ana3')
})

test('token de Google: emisor, cliente, vencimiento y correo verificado', () => {
  const ok = { iss: 'https://accounts.google.com', aud: 'cli', exp: 2000, email_verified: true, email: 'Ana@Gmail.com', sub: '123', name: 'Ana Pérez' }
  const now = 1000_000
  assert.deepEqual(checkGoogleClaims(ok, 'cli', now), { sub: '123', email: 'ana@gmail.com', name: 'Ana Pérez' })
  assert.equal(checkGoogleClaims({ ...ok, aud: 'otro' }, 'cli', now), null)
  assert.equal(checkGoogleClaims({ ...ok, iss: 'evil.com' }, 'cli', now), null)
  assert.equal(checkGoogleClaims({ ...ok, exp: 999 }, 'cli', now), null)
  assert.equal(checkGoogleClaims({ ...ok, email_verified: false }, 'cli', now), null)
  assert.equal(checkGoogleClaims(ok, '', now), null)
  assert.equal(checkGoogleClaims({ ...ok, name: undefined }, 'cli', now)?.name, 'ana')
})
