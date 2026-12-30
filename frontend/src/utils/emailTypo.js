const DOMAINS = [
  'gmail.com', 'icloud.com', 'hotmail.com', 'hotmail.fr', 'outlook.com', 'outlook.fr', 'yahoo.com', 'yahoo.fr', 'live.com', 'live.fr',
  'orange.fr', 'wanadoo.fr', 'free.fr', 'sfr.fr', 'laposte.net', 'bbox.fr',
  'gmx.de', 'gmx.net', 'web.de', 't-online.de', 'libero.it', 'virgilio.it', 'qq.com', '163.com', '126.com',
]
const OTHER_REAL_DOMAINS = ['mail.com', 'gmx.com', 'gmx.fr', 'ymail.com', 'hotmail.it', 'hotmail.de', 'hotmail.es', 'outlook.de', 'outlook.it', 'outlook.es', 'yahoo.de', 'yahoo.it', 'yahoo.es', 'live.it', 'live.de']

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i]
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

export const isCompleteEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)

export function suggestEmail(email) {
  const [name, domain = ''] = String(email).toLowerCase().split('@')
  if (!name || !domain || DOMAINS.includes(domain) || OTHER_REAL_DOMAINS.includes(domain)) return ''
  const close = DOMAINS.find((known) => distance(known, domain) <= (known.length >= 9 ? 2 : 1))
  return close ? `${name}@${close}` : ''
}
