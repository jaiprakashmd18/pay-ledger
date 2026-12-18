// ISO dates are stored and sorted independently of the display format.
export function displayDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
  return match ? match[3] + '/' + match[2] + '/' + match[1] : ''
}
export function parseDisplayDate(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim())
  if (!match) return ''
  const [, day, month, year] = match
  if (Number(year) < 1000) return ''
  const iso = year + '-' + month + '-' + day
  const stamp = Date.parse(iso + 'T00:00:00Z')
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0,10) === iso ? iso : ''
}
export function formatDateInput(value) {
  const digits = value.replace(/\D/g, '').slice(0,8)
  return [digits.slice(0,2), digits.slice(2,4), digits.slice(4)].filter(Boolean).join('/')
}
export function shiftMonth(month, delta) {
  const [y,m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m-1+delta, 1))
  return d.toISOString().slice(0,7)
}
