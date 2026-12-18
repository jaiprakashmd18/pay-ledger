import assert from 'node:assert/strict'
import {expenses,income,walletBalance,monthlySummary,excelReport,csvReport,newPlan} from './finance.js'
import {displayDate} from './dates.js'
import {makeRequest} from './api/claude.js'
const items=[
 {b:'BOG',d:'2026-12-18',a:1000,s:'=1+1'},
 {b:'BOG',d:'2026-12-18',a:5000,kind:'income'},
 {b:'BOG',to:'TBC',d:'2026-12-18',a:2000,kind:'transfer'},
 {b:'TBC',d:'2026-12-18',a:300,cur:'USD'}
]
assert.equal(expenses(items).length,2)
assert.equal(income(items).length,1)
assert.equal(walletBalance(items,'BOG','GEL',100),2100)
assert.equal(walletBalance(items,'TBC','GEL'),2000)
assert.equal(walletBalance(items,'TBC','USD'),-300)
assert.deepEqual(monthlySummary(items,'2026-12','GEL'),{income:5000,expense:1000,count:3})
assert.ok(csvReport(items,displayDate).includes("'=1+1"))
assert.ok(excelReport(items,displayDate).includes('ss:Type="String">=1+1'))
assert.throws(()=>newPlan('split',{name:'Test',amount:200,currency:'GEL',people:1}))
assert.equal(newPlan('goal',{name:'Test',amount:200,currency:'GEL',paid:100}).paid,100)
assert.ok(makeRequest({mode:'category',merchant:'Carrefour'}))
assert.equal(makeRequest({mode:'receipt',media:'text/html',image:'ABC'}),null)
assert.equal(makeRequest({mode:'chat',question:'a'.repeat(601),summary:{}}),null)
console.log('Finance, transfer, reporting and Claude input checks passed')
