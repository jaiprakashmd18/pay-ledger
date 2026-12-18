export const currencies = Object.freeze({GEL:'₾',USD:'$',EUR:'€',GBP:'£'})
export const codes = Object.keys(currencies)
export function currencyOf(item) {
  return codes.includes(item?.cur) ? item.cur : 'GEL'
}
export function moneyFor(cents, code = 'GEL') {
  return currencies[code] + (cents / 100).toFixed(2)
}
export function budgetKey(month, code) {
  return code === 'GEL' ? month : month + ':' + code
}
export function totalsFor(items) {
  const totals = Object.fromEntries(codes.map(c => [c, 0]))
  for (const item of items) totals[currencyOf(item)] += item.a
  return totals
}
export function walletValue(value) {
  const found = codes.filter(code => new RegExp('(?:' + code + '|'+(code==='USD'?'\\$':currencies[code])+')','i').test(value))
  const text = value.replace(/GEL|USD|EUR|GBP|₾|\$|€|£/gi,'').trim().replace(',','.')
  return {cur:found[0] || 'GEL', a:found.length<=1 && /^\d{1,8}(\.\d{1,2})?$/.test(text) ? Math.round(Number(text)*100) : 0}
}
