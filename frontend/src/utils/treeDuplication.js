import { t } from '../i18n/index.js'
import { getAccountErrorMessage, tooManyAttemptsMessage } from './errorMessages.js'

const POLL_MS = 1000
const FAILURES_ALLOWED = 5
const TREES_PER_ACCOUNT = 10

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })
const isPassing = (error) => !error?.status || error.status === 429 || error.status >= 500

// Suit la copie jusqu'à sa fin. Une coupure de réseau ne l'arrête pas sur le serveur : quelques essais ratés passent.
export async function waitForDuplication(fetchState, { onProgress = () => {}, signal, wait = pause } = {}) {
  let failures = 0
  while (!signal?.aborted) {
    try {
      const state = await fetchState()
      failures = 0
      if (state.status === 'done') return state.tree
      if (state.status === 'failed') throw Object.assign(new Error(state.error), { payload: { error: state.error }, finished: true })
      onProgress(state.progress)
    } catch (error) {
      if (error.finished) throw error
      if (!isPassing(error)) throw Object.assign(error, { finished: true })
      failures += 1
      if (failures > FAILURES_ALLOWED) throw error
    }
    await wait(POLL_MS)
  }
  return null
}

export function duplicationErrorMessage(error) {
  const code = error?.payload?.error || ''
  if (code === 'storage_quota_exceeded') return t("Les photos et les souvenirs prennent trop de place pour une copie. Décochez la case pour copier l'arbre sans eux.")
  if (code === 'tree_limit_reached') return t('Vous avez déjà {n} arbres, le maximum pour un compte. Supprimez-en un pour faire une copie.', { n: TREES_PER_ACCOUNT })
  if (code === 'duplication_busy') return t('Une autre copie est en cours. Réessayez dans un moment.')
  if (error?.status === 429) return tooManyAttemptsMessage(error)
  if (['storage_full', 'network_error', 'request_timeout'].includes(code)) return getAccountErrorMessage(error)
  return t("La copie n'a pas abouti. Réessayez.")
}
