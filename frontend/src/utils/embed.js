import { getSource, readBridge } from './analytics.js'

export function isEmbedded() {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('embed')
}

export function accountTabUrl(mode = 'login') {
  const lang = new URLSearchParams(window.location.search).get('lang')
  const source = getSource()
  const { distinctId, sessionId, ref } = readBridge()
  const params = new URLSearchParams({ account: mode, source: source === 'direct' ? 'demo' : source })
  if (lang) params.set('lang', lang)
  if (distinctId) params.set('ph', distinctId)
  if (sessionId) params.set('phs', sessionId)
  if (ref) params.set('ref', ref)
  return `/?${params}`
}

export function openAccountTab(mode) {
  if (!isEmbedded()) return false
  window.open(accountTabUrl(mode), '_blank', 'noopener')
  return true
}
