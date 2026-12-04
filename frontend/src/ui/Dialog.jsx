import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import Button from './Button.jsx'

/**
 * A window above the page, set apart by the scrim behind it, never by a shadow. On a phone it becomes a sheet docked at the bottom.
 * Escape and a click on the scrim close it.
 *
 * @param {object} props
 * @param {boolean} props.open Whether the window is shown.
 * @param {() => void} props.onClose Called by the close button, Escape and the scrim.
 * @param {string} props.title The title of the window, in Newsreader.
 * @param {string} [props.eyebrow] A short line above the title that says where the window comes from.
 * @param {string} [props.description] One or two sentences under the title.
 * @param {import('react').ReactNode} [props.actions] The buttons at the foot, the primary one last.
 * @param {boolean} [props.wide=false] 680 px instead of 520 px, for a window holding a list or a table.
 * @param {string} [props.closeLabel='Fermer'] The accessible name of the close button.
 * @param {import('react').ReactNode} [props.children] The body of the window.
 */
export default function Dialog({ open, onClose, title, eyebrow, description, actions, wide = false, closeLabel = 'Fermer', children }) {
  const titleId = useId()
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    ref.current?.focus()
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="pz-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className={['pz-modal', wide && 'pz-modal--wide'].filter(Boolean).join(' ')}>
        <div className="pz-modal-head">
          {eyebrow && <p className="pz-eyebrow">{eyebrow}</p>}
          <h2 id={titleId} className="pz-title">{title}</h2>
          {description && <p className="pz-sub">{description}</p>}
        </div>
        <Button variant="ghost" iconOnly className="pz-modal-close" aria-label={closeLabel} onClick={onClose}><X size={20} aria-hidden="true" /></Button>
        {children}
        {actions && <div className="pz-modal-actions">{actions}</div>}
      </div>
    </div>,
    document.body,
  )
}
