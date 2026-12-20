import assert from 'node:assert/strict'
import {salaryEstimate,periodReport,spendingForecast,recurringCandidates,statementRows,parseCsv,pdfRowsToCsv} from './upgrade.js'
const salary={dayHours:'80',dayRate:'8.50',nightHours:'60',nightRate:'12.50',overtimeHours:'0',overtimeRate:'0',bonus:'100',targetHours:'160'}
assert.deepEqual(salaryEstimate(salary),{gross:153000,hours:140,target:160,remaining:20})
assert.throws(()=>salaryEstimate({...salary,dayHours:'800'}))
assert.throws(()=>salaryEstimate({...salary,bonus:'-1'}))
const x={d:'2026-12-20',a:100,b:'BOG',cur:'GEL',kind:'expense',s:'Nikora'}
assert.equal(periodReport([x,{...x,cur:'USD'}],'2026-12-21','GEL').spent,100)
assert.equal(spendingForecast([x],'2026-12','2026-12-21','GEL','2026-12-18'),null)
assert.equal(spendingForecast([x],'2026-12','2026-12-24','GEL','2026-12-18').projected,200)
assert.equal(recurringCandidates([x,{...x,d:'2027-01-20'}]).length,1)
assert.deepEqual(parseCsv('a,b\r\n"one, two","a""b"'),[['a','b'],['one, two','a"b']])
assert.throws(()=>parseCsv('a,"x"oops'))
const csv='Date,Amount,Currency,Merchant,Type\n20/12/2026,1.00,GEL,Nikora,expense\n2026-12-20,2.00,GEL,Salary,income\n20/12/2026,-3.00,GEL,Cafe,expense\n31/02/2026,1,GEL,Wrong,expense'
const r=statementRows(csv,'BOG','2026-12-18','2026-12-21',[x])
assert.equal(r[0].duplicate,true);assert.equal(r[1].x.kind,'income');assert.equal(r[2].x.a,300);assert.ok(r[3].error)
assert.throws(()=>statementRows('Date,Amount\n2026-12-20,1','BOG','2026-12-18','2026-12-21'))
console.log('5.0 salary, forecasts, period summaries, recurring candidates and CSV import passed')

assert.equal(pdfRowsToCsv('20/12/2026 -1.00 GEL Nikora\n20/12/2026 500.00 GEL Balance').count,1)
