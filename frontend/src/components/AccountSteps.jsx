import { useEffect, useRef, useState } from 'react'
import './AccountScreens.css'
import PzBusy from './PzBusy.jsx'
import ProviderButton from './ProviderButton.jsx'
import { ForgotPassword } from './PasswordRecovery.jsx'
import { t } from '../i18n/index.js'
import { isCompleteEmail, suggestEmail } from '../utils/emailTypo.js'
import { invalidCredentialsMessage } from '../utils/errorMessages'
import { richText, withEmphasis } from '../utils/richText.jsx'
import { PRIVACY_URL } from '../utils/siteLinks.js'

const PASSWORD_MIN = 8
const finePointer = () => window.matchMedia?.('(pointer: fine)').matches

function Legal() {
  return (
    <p className="pz-small pz-auth-legal">
      {richText(
        t('En créant un compte, vous acceptez {slot}.'),
        <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">
          {t('la façon dont Parenthèse traite vos données')}
        </a>,
      )}
    </p>
  )
}

/**
 * Connexion, création et « Gardez votre arbre » : l'email d'abord, la suite dépend de l'adresse.
 * onLookup(email) renvoie { next: 'password' | 'new' | 'provider' } ou { error }.
 * keepsTree : un arbre commencé sans compte va rejoindre celui-ci. onLater : dans une fenêtre, qui se ferme sans compte.
 */
function AccountSteps({
  titleId = 'accountTitle',
  title,
  subtitle = '',
  note = null,
  keepsTree = false,
  initialStep = 'email',
  initialEmail = '',
  canRegister = true,
  passwordLogin = true,
  oidcName = '',
  onOidc,
  mailEnabled = false,
  instanceContact = '',
  loading = false,
  errorMessage = '',
  providerErrorMessage = '',
  onClearError,
  onLookup,
  onLogin,
  onRegister,
  onLater,
  laterLabel = '',
  hint = '',
  onStep,
}) {
  const [step, setStep] = useState(initialStep)
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [emailError, setEmailError] = useState('')
  const [lookupError, setLookupError] = useState('')
  const [tooShort, setTooShort] = useState(false)
  const [wrongPassword, setWrongPassword] = useState(false)
  const [suggestion, setSuggestion] = useState('')
  const [looking, setLooking] = useState(false)
  const [focusRequest, setFocusRequest] = useState(0)
  const rootRef = useRef(null)
  const inSheet = Boolean(onLater)
  const Title = inSheet ? 'h2' : 'h1'
  const busy = loading || looking
  const emailStep = step === 'email'
  const badPassword = wrongPassword || errorMessage === invalidCredentialsMessage()

  useEffect(() => { onStep?.(step) }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!focusRequest && !finePointer()) return
    const target = rootRef.current?.querySelector('[data-step-focus]')
    target?.focus()
    if (target?.type === 'email') target.select()
  }, [focusRequest, step])

  useEffect(() => {
    if (!errorMessage) return
    if (errorMessage === invalidCredentialsMessage()) setPassword('')
    setFocusRequest((n) => n + 1)
  }, [errorMessage])

  const goTo = (next) => {
    onClearError?.()
    setPassword('')
    setEmailError('')
    setLookupError('')
    setTooShort(false)
    setWrongPassword(false)
    setStep(next)
    setFocusRequest((n) => n + 1)
  }

  const lookUp = async (address) => {
    onClearError?.()
    setEmailError('')
    setLookupError('')
    setSuggestion('')
    const safeEmail = address.trim().toLowerCase()
    setEmail(safeEmail)
    if (!isCompleteEmail(safeEmail)) {
      setEmailError(t('Cette adresse n’est pas complète.'))
      setFocusRequest((n) => n + 1)
      return
    }
    setLooking(true)
    const answer = await onLookup(safeEmail)
    setLooking(false)
    if (answer.invalid) setEmailError(t('Cette adresse n’est pas complète.'))
    else if (answer.error) setLookupError(answer.error)
    else {
      if (answer.next === 'new') setSuggestion(suggestEmail(safeEmail))
      if (answer.next !== 'new' || canRegister) {
        goTo(answer.next)
        return
      }
      setEmailError(t('Il n’y a pas de compte avec cette adresse, et cette instance n’en accepte plus de nouveaux. Demandez à la personne qui l’héberge.'))
    }
    setStep('email')
    setFocusRequest((n) => n + 1)
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (busy) return
    if (emailStep) {
      lookUp(email)
      return
    }
    onClearError?.()
    if (password.length < PASSWORD_MIN) {
      if (step === 'new') setTooShort(true)
      else setWrongPassword(password.length > 0)
      setFocusRequest((n) => n + 1)
      return
    }
    if (step === 'new') onRegister(email, password)
    else onLogin(email, password)
  }

  if (step === 'forgot') {
    return (
      <div className="account-steps" ref={rootRef}>
        <ForgotPassword
          titleId={titleId}
          inSheet={inSheet}
          mailEnabled={mailEnabled}
          contact={instanceContact}
          oidcName={oidcName}
          onOidcLogin={onOidc}
          onBack={() => goTo(email ? 'password' : 'email')}
          defaultEmail={email}
        />
      </div>
    )
  }

  const heading = {
    email: { title, sub: subtitle },
    password: { title: withEmphasis(keepsTree ? t('Vous avez <em>déjà un compte</em>') : t('Bon <em>retour</em>')), sub: keepsTree ? t('Votre arbre va le rejoindre.') : '' },
    new: { title: richText(t('Créez votre *compte*')), sub: keepsTree ? t('Il n’y a pas encore de compte avec cette adresse. Votre arbre sera gardé dans celui-ci.') : t('Il n’y a pas encore de compte avec cette adresse.') },
    provider: { title: withEmphasis(t('Ce compte s’ouvre avec <em>{name}</em>', { name: oidcName })), sub: keepsTree ? t('Il n’a pas de mot de passe. Votre arbre va le rejoindre.') : t('Il n’a pas de mot de passe.') },
  }[step]

  const later = inSheet && <button type="button" className="pz-btn pz-btn--ghost" onClick={() => onLater('button')} disabled={busy}>{laterLabel}</button>
  const submit = {
    email: [t('Continuer'), t('Un instant')],
    password: [t('Se connecter'), t('Connexion')],
    new: [t('Créer mon compte'), t('Création du compte')],
  }[step]
  const submitButton = submit && (
    <button type="submit" className={`pz-btn pz-btn--primary${inSheet ? '' : ' pz-btn--block'}`} disabled={busy}>
      <PzBusy busy={busy} busyLabel={submit[1]}>{submit[0]}</PzBusy>
    </button>
  )
  const actions = inSheet ? <div className="pz-modal-actions account-steps-actions">{later}{submitButton}</div> : submitButton
  const providerError = providerErrorMessage || (!passwordLogin && errorMessage)
  const formError = lookupError || errorMessage || (step === 'provider' && providerErrorMessage)

  return (
    <div className="account-steps" ref={rootRef}>
      <div className={inSheet ? 'pz-modal-head account-steps-head' : 'pz-auth-head'}>
        <Title id={titleId} className="pz-title">{heading.title}</Title>
        {heading.sub && <p id={`${titleId}Sub`} className="pz-sub">{heading.sub}</p>}
      </div>
      {note}

      {emailStep && onOidc && <ProviderButton name={oidcName} onClick={onOidc} disabled={busy} alone={!passwordLogin} />}
      {emailStep && providerError && <div className="account-error pz-error" role="alert">{providerError}</div>}
      {emailStep && onOidc && passwordLogin && <div className="pz-divider">{t('ou')}</div>}

      {passwordLogin ? (
        <form className="pz-auth-form" onSubmit={handleSubmit} noValidate>
          <div className="pz-field">
            <label htmlFor="accountEmail">{t('Email')}</label>
            <div className={`account-email${emailStep ? '' : ' is-set'}`}>
              <input
                id="accountEmail"
                name="username"
                type="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="username"
                placeholder={t('camille@exemple.fr')}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                readOnly={!emailStep}
                tabIndex={emailStep ? undefined : -1}
                aria-invalid={emailError ? true : undefined}
                aria-describedby={emailStep && (emailError || hint) ? 'accountEmailNote' : undefined}
                data-step-focus={emailStep ? '' : undefined}
                required
              />
              {!emailStep && (
                <button type="button" className="pz-link account-email-edit" onClick={() => { setSuggestion(''); goTo('email') }} aria-label={t('Modifier l’email')} disabled={busy}>{t('Modifier')}</button>
              )}
            </div>
            {emailError
              ? <p id="accountEmailNote" className="pz-field-error" role="alert">{emailError}</p>
              : emailStep && hint && <p id="accountEmailNote" className="pz-hint">{hint}</p>}
            {suggestion && (step === 'new' || emailError) && (
              <p className="pz-hint">
                {richText(t('Vous vouliez écrire {slot} ?'), <button type="button" className="pz-link account-steps-link" onClick={() => lookUp(suggestion)} disabled={busy}>{suggestion}</button>)}
              </p>
            )}
          </div>

          {step === 'password' && (
            <div className="pz-field">
              <div className="pz-field-head">
                <label htmlFor="accountPassword">{t('Mot de passe')}</label>
                <button type="button" className="pz-link account-steps-link" onClick={() => goTo('forgot')} disabled={busy}>{t('Mot de passe oublié ?')}</button>
              </div>
              <input
                key="current"
                id="accountPassword"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => { setPassword(event.target.value); setWrongPassword(false) }}
                maxLength={128}
                aria-invalid={badPassword ? true : undefined}
                aria-describedby={badPassword || errorMessage ? 'accountError' : heading.sub ? `${titleId}Sub` : undefined}
                data-step-focus=""
                required
              />
            </div>
          )}

          {step === 'new' && (
            <div className="pz-field">
              <label htmlFor="accountPassword">{t('Choisissez un mot de passe')}</label>
              <input
                key="new"
                id="accountPassword"
                name="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => { setPassword(event.target.value); setTooShort(false) }}
                minLength={PASSWORD_MIN}
                maxLength={128}
                aria-invalid={tooShort ? true : undefined}
                aria-describedby={`${titleId}Sub accountPasswordNote`}
                data-step-focus=""
                required
              />
              <p id="accountPasswordNote" className={tooShort ? 'pz-field-error' : 'pz-hint'} role={tooShort ? 'alert' : undefined}>{t('8 caractères minimum.')}</p>
            </div>
          )}

          {step === 'provider' && (onOidc
            ? <ProviderButton name={oidcName} onClick={onOidc} disabled={busy} alone stepFocus />
            : <p className="pz-auth-note">{t('{name} ne marche pas dans cette application. Ouvrez Parenthèse dans votre navigateur.', { name: oidcName })}</p>)}

          {(step === 'password' && badPassword) ? (
            <div id="accountError" className="account-error pz-error" role="alert">
              <span>
                {t('Ce n’est pas le bon mot de passe.')}{' '}
                <button type="button" className="pz-link account-steps-link" onClick={() => goTo('forgot')} disabled={busy}>{t('Recevoir un lien pour le changer')}</button>
              </span>
            </div>
          ) : formError && <div id="accountError" className="account-error pz-error" role="alert">{formError}</div>}

          {((emailStep && onOidc && canRegister) || step === 'new') && <Legal />}
          {(submitButton || inSheet) && actions}
        </form>
      ) : (
        <>
          {canRegister && <Legal />}
          {inSheet && actions}
        </>
      )}
    </div>
  )
}

export default AccountSteps
