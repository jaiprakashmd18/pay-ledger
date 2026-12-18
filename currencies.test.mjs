import assert from 'node:assert/strict'
import {currencyOf,moneyFor,budgetKey,totalsFor,walletValue} from './currencies.js'
assert.deepEqual(totalsFor([{a:100},{a:250,cur:'GEL'},{a:100,cur:'USD'},{a:200,cur:'EUR'},{a:300,cur:'GBP'}]),{GEL:350,USD:100,EUR:200,GBP:300})
assert.equal(currencyOf({a:3}),'GEL')
assert.equal(budgetKey('2026-12','GEL'),'2026-12')
assert.equal(budgetKey('2026-12','USD'),'2026-12:USD')
assert.equal(moneyFor(100,'GBP'),'£1.00')
for (const [raw,cur,a] of [['10.52','GEL',1052],['₾12,50','GEL',1250],['$12.50','USD',1250],['12 USD','USD',1200],['€30','EUR',3000],['£1.25','GBP',125]]) assert.deepEqual(walletValue(raw),{cur,a})
assert.equal(walletValue('USD €2').a,0)
assert.equal(walletValue('¥5').a,0)
console.log('Four currency totals, existing GEL records and Wallet parsing passed')
