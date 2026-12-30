import { useEffect, useRef, useState } from 'react'
import { fetchTreeDuplication, startTreeDuplication } from '../api/treeApi'
import { t } from '../i18n/index.js'
import { Button, Dialog, Field } from '../ui'
import { toErrorCode, toOpaqueTreeId, trackAppEvent } from '../utils/analytics.js'
import { duplicationErrorMessage, waitForDuplication } from '../utils/treeDuplication.js'

const NAME_MAX = 120
const FORM_ID = 'duplicate-tree-form'

export default function DuplicateTreeDialog({ treeId, treeName, authToken, onClose, onDuplicated }) {
  const [name, setName] = useState(() => t('{name} (copie)', { name: treeName.slice(0, NAME_MAX - 10).trim() }))
  const [withMedia, setWithMedia] = useState(true)
  const [copying, setCopying] = useState(false)
  const [startedId, setStartedId] = useState(null)
  const [progress, setProgress] = useState(null)
  const [nameError, setNameError] = useState('')
  const [error, setError] = useState('')
  const busy = useRef(false)
  const lifetime = useRef(null)
  const nameField = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller.signal
    return () => controller.abort()
  }, [])

  // Après l'ouverture de la fenêtre, pour qu'elle rende ensuite le focus au bouton
  useEffect(() => { nameField.current?.focus() }, [])

  const submit = async (event) => {
    event.preventDefault()
    if (busy.current) return
    if (name.trim().length < 2) {
      setNameError(t("Le nom de l'arbre est trop court."))
      return
    }
    busy.current = true
    setCopying(true)
    setError('')
    const signal = lifetime.current
    try {
      // Après une coupure, « Réessayer » reprend la copie déjà lancée
      const copyId = startedId ?? (await startTreeDuplication(treeId, { name: name.trim(), withMedia }, authToken)).copyId
      setStartedId(copyId)
      const copy = await waitForDuplication(() => fetchTreeDuplication(treeId, copyId, authToken), { onProgress: setProgress, signal })
      if (!copy) return
      await onDuplicated(copy)
      trackAppEvent('tree_duplicated', { with_media: withMedia, tree_id: toOpaqueTreeId(copy.id) })
    } catch (failure) {
      if (signal?.aborted) return
      if (failure.finished) setStartedId(null)
      trackAppEvent('tree_duplicate_failed', { with_media: withMedia, error: toErrorCode(failure) })
      setError(duplicationErrorMessage(failure))
    } finally {
      busy.current = false
      setCopying(false)
      setProgress(null)
    }
  }

  const locked = copying || startedId !== null
  return (
    <Dialog
      open
      nested
      busy={copying}
      onClose={onClose}
      closeLabel={t('Fermer')}
      title={t('Dupliquer cet arbre')}
      description={t("Les deux arbres sont ensuite séparés. Ce que vous changez dans l'un ne change pas l'autre.")}
      actions={<>
        <Button variant="ghost" onClick={onClose} disabled={copying}>{t('Annuler')}</Button>
        <Button type="submit" form={FORM_ID} loading={copying} loadingLabel={t('Copie en cours')}>{error ? t('Réessayer') : t('Dupliquer')}</Button>
      </>}
    >
      <form id={FORM_ID} className="ts-duplicate" onSubmit={submit}>
        <Field
          ref={nameField}
          label={t('Nom de la copie')}
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          error={nameError}
          disabled={locked}
          onChange={(event) => { setName(event.target.value); setNameError('') }}
        />
        <label className={withMedia ? 'ts-choice is-active' : 'ts-choice'}>
          <input type="checkbox" checked={withMedia} disabled={locked} onChange={(event) => setWithMedia(event.target.checked)} />
          <span className="ts-choice-text">
            <strong>{t('Copier aussi les photos et souvenirs')}</strong>
            <small>{t('Portraits, photos, vidéos, voix et documents.')}</small>
          </span>
        </label>
        <p className="ts-duplicate-progress" role="status">
          {copying && (progress === null ? t('Copie en cours') : t('Copie en cours, {percent} %', { percent: Math.floor(progress * 100) }))}
        </p>
        {error && <p className="pz-error" role="alert">{error}</p>}
      </form>
    </Dialog>
  )
}
