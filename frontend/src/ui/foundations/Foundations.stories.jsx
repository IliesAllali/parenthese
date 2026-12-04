import { colors, contrast, hexOf, sizes } from './tokens.js'
import './foundations.css'

const paper = hexOf('color.background.page')
const surface = hexOf('color.background.surface')
const ink = hexOf('color.text.default')
const isSurface = (t) => ['background', 'border'].includes(t.path[1]) || t.path.join('.') === 'color.accent.50' || t.path.join('.').endsWith('.background')

const textGroups = ['color.text.', 'color.accent.700', 'color.accent.800', 'color.danger.default', 'color.danger.strong', 'color.success.default', 'color.warning.default', 'color.link', 'color.tree.birthday', 'color.memory.place', 'color.memory.route', 'color.memory.route-strong']
const isText = (t) => textGroups.some((p) => t.path.join('.') === p || (p.endsWith('.') && t.path.join('.').startsWith(p))) && !t.path.join('.').startsWith('color.text.faint')
const ownBackground = (t, list) => t.path[2] === 'default' && list.find((o) => o.path[1] === t.path[1] && o.path[2] === 'background')

function Ratio({ fg, bg, alpha, text }) {
  if (alpha < 1) return <span className="fd-ratio fd-ratio--na">translucide</span>
  const r = contrast(fg, bg)
  const min = text ? 4.5 : 3
  return <span className={`fd-ratio ${r >= min ? 'fd-ratio--ok' : 'fd-ratio--low'}`}>{r.toFixed(2)}{r >= min ? '' : ` < ${String(min).replace('.', ',')}`}</span>
}

function Palette() {
  const list = colors()
  const groups = [...new Set(list.map((t) => t.path[1]))]
  return (
    <div className="fd">
      <p className="fd-lead">{list.length} couleurs, lues dans <code>design-system/tokens/semantic.tokens.json</code>. Contraste WCAG calculé depuis ces valeurs : une couleur de texte ou de trait sur le papier et sur la surface (4,5 pour un texte, 3 pour un trait), un fond avec le texte posé dessus.</p>
      {groups.map((g) => (
        <section key={g} className="fd-group">
          <h2 className="fd-h">{g}</h2>
          <div className="fd-grid">
            {list.filter((t) => t.path[1] === g).map((t) => (
              <article key={t.name} className="fd-swatch">
                <div className="fd-chip" style={{ background: `var(${t.name})` }} />
                <div className="fd-meta">
                  <code className="fd-name">{t.name}</code>
                  <span className="fd-value">{t.hex}{t.alpha < 1 ? ` · ${Math.round(t.alpha * 100)} %` : ''}{t.alias ? ` · ${t.alias}` : ''}</span>
                  {isSurface(t)
                    ? <span className="fd-ratios"><span>texte <code>--pz-ink</code> dessus</span><Ratio fg={ink} bg={t.hex} alpha={t.alpha} text /></span>
                    : <>
                        <span className="fd-ratios"><span>sur le papier</span><Ratio fg={t.hex} bg={paper} alpha={t.alpha} text={isText(t)} /></span>
                        <span className="fd-ratios"><span>sur la surface</span><Ratio fg={t.hex} bg={surface} alpha={t.alpha} text={isText(t)} /></span>
                        {ownBackground(t, list) && <span className="fd-ratios"><span>sur <code>{ownBackground(t, list).name}</code></span><Ratio fg={t.hex} bg={ownBackground(t, list).hex} alpha={t.alpha} text /></span>}
                      </>}
                  {t.description && <p className="fd-desc">{t.description}</p>}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function Type() {
  const list = sizes('font-size.')
  return (
    <div className="fd">
      <p className="fd-lead">L’échelle de Tailwind en rem, nommée par rôle. Rien de ce qui se lit ne descend sous 14 px.</p>
      {list.map((t) => {
        const serif = ['name', 'heading', 'title', 'title-compact'].includes(t.path[1])
        return (
          <div key={t.name} className="fd-row">
            <div className="fd-row-meta">
              <code className="fd-name">{t.name}</code>
              <span className="fd-value">{t.css} · {parseFloat(t.css) * 16} px · {t.alias}</span>
            </div>
            <p className="fd-specimen" style={{ fontSize: `var(${t.name})`, fontFamily: serif ? 'var(--pz-serif)' : 'var(--pz-sans)' }}>Louise Martin, née à Lyon en 1931</p>
            {t.description && <p className="fd-desc">{t.description}</p>}
          </div>
        )
      })}
    </div>
  )
}

function Spacing() {
  const list = sizes('space.')
  return (
    <div className="fd">
      <p className="fd-lead">Une base de 4. Toute marge, tout espacement et tout rembourrage prend une de ces valeurs.</p>
      {list.map((t) => (
        <div key={t.name} className="fd-row fd-row--inline">
          <code className="fd-name">{t.name}</code>
          <span className="fd-value">{t.css}</span>
          <span className="fd-bar" style={{ width: `var(${t.name})` }} />
        </div>
      ))}
    </div>
  )
}

function Radii() {
  const list = sizes('radius.').filter((t) => !['small', 'medium', 'large'].includes(t.path[1]))
  return (
    <div className="fd">
      <p className="fd-lead">Les rayons suivent l’imbrication : une feuille, une carte dedans, un contrôle dans la carte. Rayon intérieur = rayon extérieur − marge.</p>
      <div className="fd-grid">
        {list.map((t) => (
          <article key={t.name} className="fd-swatch">
            <div className="fd-radius" style={{ borderRadius: `var(${t.name})` }} />
            <div className="fd-meta">
              <code className="fd-name">{t.name}</code>
              <span className="fd-value">{t.css} · {t.alias}</span>
              {t.description && <p className="fd-desc">{t.description}</p>}
            </div>
          </article>
        ))}
      </div>
      <h2 className="fd-h">Coins concentriques</h2>
      <div className="fd-nest fd-nest--sheet">
        <div className="fd-nest fd-nest--card">
          <div className="fd-nest fd-nest--control" />
        </div>
      </div>
    </div>
  )
}

export default { title: 'Foundations', parameters: { layout: 'padded', controls: { disable: true }, actions: { disable: true } }, tags: ['!autodocs'] }

export const Colors = { render: Palette }
export const Typography = { render: Type }
export const SpacingScale = { name: 'Spacing', render: Spacing }
export const Radius = { render: Radii }
