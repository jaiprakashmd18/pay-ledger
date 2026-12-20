import assert from 'node:assert/strict'
import {salaryEstimate,periodReport,spendingForecast,recurringCandidates,statementRows,parseCsv,pdfRowsToCsv,bogStatementToCsv,tbcStatementToCsv} from './upgrade.js'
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

const item=(str,x,y,width=20)=>({str,transform:[1,0,0,1,x,y],width});
const bog=bogStatementToCsv([[
 item('Date',48,700),item('Details',104,700),item('GEL',408,700,16),item('USD',451,700,17),item('EUR',496,700,16),item('GBP',540,700,16),
 item('01/12/2026',47,677,46),item('Payment - Amount: GEL40.00; Merchant: Sample Shop, City;',110,679,250),item('-0.60',409,679),
 item('01/12/2026',47,637,46),item('Incoming Transfer - Amount: GEL5.00; Sender: Test Person;',110,639,250),item('5.0',413,639,13),
 item('02/12/2026',47,597,46),item('Income - Amount USD2.00; Foreign Exchange.',110,599,250),item('2.0',457,599,13),
 item('Balance',47,560),item('100.00',403,560)
]]);
assert.equal(bog.matched,true);assert.equal(bog.total,3);assert.equal(bog.count,2);assert.equal(bog.excluded,1);assert.equal(bog.issues.length,0);
const bogRows=statementRows(bog.csv,'BOG','2000-01-01','2026-12-21');
assert.equal(bogRows[0].x.a,60);assert.match(bogRows[0].review,/adjustment/);assert.equal(bogRows[1].x.kind,'income');assert.equal(bogRows[1].x.s,'Incoming transfer');assert.ok(!bog.csv.includes('Test Person'));
console.log('BOG table geometry, posted amount, FX exclusion, and private remitter redaction passed');

const tbc=tbcStatementToCsv([[
 item('საწყისი ნაშთი',58,740),item('100.00',286,740),item('GEL',321,740),
 item('თარიღი',60,700),item('დანიშნულება',206,700),item('გასული',659,700),item('შემოსული',711,700),item('ბალანსი',769,700),
 item('01/12/2026',54,670),item('POS wallet - Sample Shop, 12.50 GEL',107,670),item('12.50',653,670),item('87.50',769,670),
 item('01/12/2026',54,640),item('Private transfer within TBC',107,640),item('5.00',706,640),item('92.50',769,640),
 item('02/12/2026',54,610),item('Transfer to own account',107,610),item('2.50',653,610),item('90.00',769,610)
]]);
assert.equal(tbc.matched,true);assert.equal(tbc.total,3);assert.equal(tbc.count,2);assert.equal(tbc.excluded,1);assert.equal(tbc.issues.length,0);
const tbcRows=statementRows(tbc.csv,'TBC','2000-01-01','2026-12-21');
assert.equal(tbcRows[0].x.a,1250);assert.equal(tbcRows[0].x.kind,'expense');assert.equal(tbcRows[0].x.cur,'GEL');assert.equal(tbcRows[1].x.kind,'income');assert.ok(tbcRows[1].review);
console.log('TBC Georgian statement header, account currency, running balance and transfer exclusion passed');
