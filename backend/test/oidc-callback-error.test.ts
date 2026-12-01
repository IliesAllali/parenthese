import * as client from 'openid-client'
import { describe, expect, it } from 'vitest'

import { callbackErrorCode } from '../src/lib/oidc.js'

const response = new Response(null, { status: 401 })

describe('erreur au retour du fournisseur OIDC', () => {
  it('le fournisseur refuse la connexion', () => {
    const error = new client.AuthorizationResponseError('denied', { cause: new URLSearchParams('error=access_denied') })
    expect(callbackErrorCode(error)).toBe('oidc_denied')
  })

  it('le fournisseur ne reconnaît pas le client, par un en-tête WWW-Authenticate', () => {
    const error = new client.WWWAuthenticateChallengeError('challenge', {
      cause: [{ scheme: 'bearer', parameters: { realm: 'Doorkeeper', error: 'invalid_client' } }],
      response,
    })
    expect(callbackErrorCode(error)).toBe('oidc_client_rejected')
  })

  it('le fournisseur ne reconnaît pas le client, dans le corps de la réponse', () => {
    const error = new client.ResponseBodyError('body', { cause: { error: 'invalid_client' }, response })
    expect(callbackErrorCode(error)).toBe('oidc_client_rejected')
  })

  it('le fournisseur ne répond pas', () => {
    const error = new TypeError('fetch failed', { cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }) })
    expect(callbackErrorCode(error)).toBe('oidc_unavailable')
  })

  it('un ID token invalide reste un échec simple', () => {
    expect(callbackErrorCode(new Error('unexpected ID Token "aud" (audience) claim value'))).toBe('oidc_failed')
    const error = new client.ResponseBodyError('body', { cause: { error: 'invalid_grant' }, response: new Response(null, { status: 400 }) })
    expect(callbackErrorCode(error)).toBe('oidc_failed')
  })
})
