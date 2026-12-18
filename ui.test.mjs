import {Window} from 'happy-dom'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import * as dates from './dates.js'
import * as currencies from './currencies.js'
import * as finance from './finance.js'
const w = new Window({url:'https://pay-ledger-rosy.vercel.app/' , settings:{disableJavaScriptEvaluation:true,disableJavaScriptFileLoading:true,disableCSSFileLoading:true}})
const d = w.document
d.write(readFileSync('public/index.html','utf8').replace('<script src="/app.js" defer></script>',''))
const src=readFileSync('app.js','utf8').replace(/^import .*\n/gm,'').split('startSession().catch')[0]
const ctx={document:d,window:w,location:w.location,history:w.history,localStorage:w.localStorage,matchMedia:w.matchMedia.bind(w),Option:class {constructor(label,value){const o=d.createElement('option');o.textContent=label;o.value=value;return o}},...dates,...currencies,...finance,assert}
const test = new Function(...Object.keys(ctx), 'return (async()=>{'+src+`
 const current=today()
 db={items:[
 {id:1,b:'BOG',a:200,s:'Legacy',n:'',c:'Other',d:current},
 {id:2,b:'TBC',a:1000,cur:'USD',s:'USD test',n:'',c:'Dining',d:current},
 {id:3,b:'TBC',a:300,cur:'EUR',s:'EUR test',n:'',c:'Other',d:current},
 {id:4,b:'BOG',a:400,cur:'GBP',s:'GBP test',n:'',c:'Other',d:current}
 ],limits:{[current.slice(0,7)]:500}}
 render()
 assert.equal($('total').textContent,'₾2.00')
 assert.equal($('currencyPanel').querySelectorAll('button').length,4)
 assert.ok($('list').textContent.includes(displayDate(current)))
 assert.ok($('list').textContent.includes('Legacy'))
 assert.ok(!$('list').textContent.includes('USD test'))
 $('currencyPanel').querySelector('[data-currency="USD"]').click()
 assert.equal($('total').textContent,'$10.00')
 assert.ok($('list').textContent.includes('USD test'))
 assert.ok(!$('list').textContent.includes('Legacy'))
 assert.ok($('budgetMeter').hidden)
 $('action2').click()
 assert.equal($('budgetLabel').textContent,'Limit in USD')
 budgetDialog.close()
 $('currencyPanel').querySelector('[data-currency="GEL"]').click()
 assert.equal($('budgetMeter').max,500)
 edit(db.items[0])
 assert.equal(day.value,displayDate(current))
 assert.equal(currency.value,'GEL')
 editor.close()
 tap('TBC/£12.50')
 assert.equal(amt.value,'12.50')
 assert.equal(currency.value,'GBP')
 assert.equal(day.value,displayDate(current))
 editor.close()
 tap('BOG/10')
 assert.equal(currency.value,'GEL')
 assert.equal(amt.value,'10.00')
 editor.close()
 persist=async()=>true
 edit({b:'TBC',cur:'USD',d:current,a:1234,s:'Test merchant'})
 await payment.onsubmit({preventDefault(){}})
 assert.equal(db.items[0].d,current)
 assert.equal(db.items[0].cur,'USD')
 assert.equal(db.items[0].a,1234)
 assert.equal(viewCurrency,'USD')
 budget();$('budgetAmount').value='50.00'
 await $('budgetForm').onsubmit({preventDefault(){}})
 assert.equal(db.limits[budgetKey(month.value,'USD')],5000)
 assert.equal(db.limits[month.value],500)
 chooseBank('TBC')
 assert.ok($('aiPrompt').textContent.includes('/#TBC/'))
 chooseBank('BOG')
 assert.ok($('aiPrompt').textContent.includes('/#BOG/'))
 setTheme('dark')
 assert.equal(document.documentElement.dataset.theme,'dark')
 assert.equal(localStorage.getItem('pay-ledger-theme'),'dark')
 setTheme('light')
 assert.equal(document.documentElement.dataset.theme,'light')
 page('wallets')
 assert.equal($('walletsPage').hidden,false)
 assert.ok(!$('walletsPage').textContent.includes('Bank connections'))
 assert.ok($('walletsPage').textContent.includes('Apple Pay tracking'))
 assert.equal($('homePage').hidden,true)
 $('openingWallet').value='Cash';$('openingCurrency').value='GEL';$('openingAmount').value='100'
 await $('openingForm').onsubmit({preventDefault(){}})
 assert.equal(db.opening['Cash:GEL'],10000)
 edit({b:'Cash',cur:'GEL',d:current,a:5000,s:'Salary',kind:'income'})
 await payment.onsubmit({preventDefault(){}})
 assert.equal(db.items[0].kind,'income')
 assert.equal($('incomeTotal').textContent,'₾50.00')
 edit({b:'Cash',to:'TBC',cur:'GEL',d:current,a:1000,kind:'transfer'})
 await payment.onsubmit({preventDefault(){}})
 assert.equal(db.items[0].kind,'transfer')
 assert.equal(walletBalance(db.items,'Cash','GEL',db.opening['Cash:GEL']),14000)
 assert.equal($('total').textContent,'₾2.00')
 page('analytics')
 editPlan()
 $('planName').value='Travel';$('planAmount').value='100';$('planPaid').value='10'
 await $('planForm').onsubmit({preventDefault(){}})
 assert.equal(db.plans.length,1)
 assert.equal(db.plans[0].paid,1000)
 assert.ok($('plans').textContent.includes('Travel'))
 assert.equal($('planDialog').open,false)
 console.log('DOM tests passed: dates, four currency views, separate budgets, legacy Wallet links, prompt selection, theme')
 })()`)
await test(...Object.values(ctx))
await w.close()
