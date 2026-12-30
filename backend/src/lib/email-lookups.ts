import type { FastifyReply, FastifyRequest } from 'fastify'

import { rateLimitKey } from './rate-limit-key.js'

// Savoir si une adresse a un compte : on compte les adresses différentes, pas les essais. Une famille sur la même
// connexion peut se tromper de mot de passe ou créer ses comptes un par un, un relevé d'adresses s'arrête à la onzième.
export const EMAIL_LOOKUP_MAX = 10
export const EMAIL_LOOKUP_WINDOW_MS = 15 * 60 * 1000

const lookups = new Map<string, Map<string, number>>()

export function forgetEmailLookups(): void {
  lookups.clear()
}

export function refuseEmailLookup(request: FastifyRequest, reply: FastifyReply, email: string): boolean {
  const now = Date.now()
  for (const [key, seen] of lookups) {
    for (const [address, at] of seen) if (now - at >= EMAIL_LOOKUP_WINDOW_MS) seen.delete(address)
    if (seen.size === 0) lookups.delete(key)
  }

  const key = rateLimitKey(request.ip)
  const seen = lookups.get(key) ?? new Map<string, number>()
  if (seen.has(email)) return false
  if (seen.size >= EMAIL_LOOKUP_MAX) {
    const freed = Math.min(...seen.values()) + EMAIL_LOOKUP_WINDOW_MS
    reply.header('Retry-After', String(Math.max(1, Math.ceil((freed - now) / 1000))))
    void reply.code(429).send({ error: 'too_many_emails' })
    return true
  }
  seen.set(email, now)
  lookups.set(key, seen)
  return false
}
