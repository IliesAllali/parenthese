/**
 * A short label in a pill: a profession, a role, a state. Text people read stays at 14 px; the small size is for a count nobody needs to read.
 *
 * @param {object} props
 * @param {'neutral' | 'accent'} [props.tone='neutral'] Accent for what concerns the person looking, neutral for a plain fact.
 * @param {boolean} [props.dot=false] A dot before the label, for something new or waiting.
 * @param {'default' | 'small'} [props.size='default'] Small (12 px) only for a count or a key that carries nothing essential.
 * @param {import('react').ReactNode} props.children The label.
 */
export default function Badge({ tone = 'neutral', dot = false, size = 'default', className = '', children, ...rest }) {
  const classes = ['pz-tag', tone === 'accent' && 'pz-tag--accent', dot && 'pz-tag--dot', size === 'small' && 'pz-tag--small', className].filter(Boolean).join(' ')
  return <span className={classes} {...rest}>{children}</span>
}
