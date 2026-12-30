import { useEffect, useEffectEvent, useRef } from 'react'
import AccountSteps from './AccountSteps.jsx'
import { withEmphasis } from '../utils/richText.jsx'
import { t } from '../i18n/index.js'
import { dialogStack, nextFocus } from '../ui/dialogStack.js'
import { deletionDayAfter, formatDay } from '../utils/provisionalDeletion.js'

function KeepTreeSheet({ reason = 'menu', lastVisitAt = null, deletionAt = null, inApp = false, loading = false, onClose, ...steps }) {
  const box = useRef(null)
  const escape = useEffectEvent(() => { if (!loading) onClose?.('escape') })

  useEffect(() => {
    const entry = {}
    const previous = document.activeElement
    dialogStack.push(entry)
    if (!box.current?.contains(document.activeElement)) box.current?.focus()
    const onKey = (event) => {
      if (!dialogStack.isTop(entry)) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        escape()
      }
      if (event.key === 'Tab' && box.current) {
        const target = nextFocus(box.current, document.activeElement, event.shiftKey)
        if (target) { event.preventDefault(); target.focus() }
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      dialogStack.remove(entry)
      if (previous?.isConnected) previous.focus()
    }
  }, [])

  const forShare = reason === 'share'
  const blocking = forShare || reason === 'manager'
  const missedDeletion = formatDay(deletionDayAfter(lastVisitAt))
  const deletion = formatDay(deletionAt)
  const title = forShare
    ? t("Pour l'envoyer, <em>gardez votre arbre</em>")
    : reason === 'manager' ? t('Pour inviter, <em>gardez votre arbre</em>') : t('Gardez <em>votre arbre</em>')
  const subtitle = forShare
    ? t('Il faut un compte pour relire ce que la famille ajoute.')
    : reason === 'manager'
      ? t("Il faut un compte pour gérer l'arbre à plusieurs.")
      : reason === 'return' && missedDeletion
        ? t('Sans compte, votre arbre allait être supprimé le {date}, 30 jours après votre dernière visite.', { date: missedDeletion })
        : inApp
          ? t("Ouvert dans une application, l'arbre ne suivra pas dans votre navigateur. Sans compte, il sera supprimé le {date} si vous ne revenez pas avant.", { date: deletion })
          : t('Sans compte, votre arbre et ses photos seront supprimés le {date} si vous ne revenez pas avant.', { date: deletion })

  return (
    <div className="pz-overlay" onClick={(event) => { if (event.target === event.currentTarget && !loading) onClose?.('backdrop') }}>
      <div ref={box} tabIndex={-1} className="pz-modal keep-tree" role="dialog" aria-modal="true" aria-labelledby="keepTreeTitle">
        <AccountSteps
          {...steps}
          titleId="keepTreeTitle"
          title={withEmphasis(title)}
          subtitle={subtitle}
          hint={t('Si vous avez déjà un compte, votre arbre le rejoindra.')}
          keepsTree
          loading={loading}
          onLater={onClose}
          laterLabel={blocking ? t('Annuler') : t('Plus tard')}
        />
      </div>
    </div>
  )
}

export default KeepTreeSheet
