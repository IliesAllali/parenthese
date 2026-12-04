import { ShieldCheck } from 'lucide-react'
import logoUrl from '../assets/parenthese-logo.svg?url'
import './AccountScreens.css'
import PzBusy from './PzBusy.jsx'
import TreeMark from './TreeMark.jsx'
import { t } from '../i18n/index.js'
import { richText } from '../utils/richText.jsx'

export default function OidcClaimScreen({ email, tree, providerName, loading, errorMessage, onConfirm, onCancel }) {
  const people = tree?.people ?? 0
  return (
    <div className="account-dashboard pz-screen">
      <div className="pz-screen-inner">
        <img src={logoUrl} alt="Parenthèse" className="pz-screen-logo" />

        <div className="pz-card pz-screen-card pz-auth">
          <div className="pz-auth-head">
            <h1 className="pz-title">{richText(t("C'est bien *votre compte* ?"))}</h1>
            <p className="pz-sub">
              {richText(t('{name} confirme que {slot} est à vous. Un compte Parenthèse avec mot de passe existe déjà à cette adresse.', { name: providerName }), <strong>{email}</strong>)}
            </p>
          </div>

          {tree && (
            <div className="pz-tree-item claim-tree">
              <TreeMark base="pz-tree-mono" name={tree.name} icon={tree.icon} />
              <span className="claim-tree-text">
                <span className="pz-tree-name">{tree.name}</span>
                <span className="pz-small">{people === 1 ? t('{n} personne', { n: people }) : t('{n} personnes', { n: people })}</span>
              </span>
            </div>
          )}

          <p className="pz-auth-note claim-note">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>{t('En continuant, {name} remplace votre mot de passe pour entrer dans ce compte, et les autres appareils sont déconnectés.', { name: providerName })}</span>
          </p>

          {errorMessage && <div className="account-error pz-error" role="alert">{errorMessage}</div>}

          <button type="button" className="pz-btn pz-btn--primary pz-btn--block" onClick={onConfirm} disabled={loading}>
            <PzBusy busy={loading} busyLabel={t('Connexion')}>{tree ? t("Oui, c'est mon arbre") : t("Oui, c'est mon compte")}</PzBusy>
          </button>

          <button type="button" className="pz-btn pz-btn--ghost pz-btn--block" onClick={onCancel} disabled={loading}>
            {t('Je ne reconnais pas ce compte')}
          </button>
        </div>
      </div>
    </div>
  )
}
