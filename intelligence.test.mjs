import assert from 'node:assert/strict'
import {calendarDays,nextSalary,dailyAllowance,budgetScore,matchesTransaction,createCard,selectedShare} from './intelligence.js'
import {deriveVault,sealVault,openVault} from './vault.js'
assert.equal(calendarDays('2027-02').offset,0)
assert.equal(calendarDays('2028-02').days.length,29)
assert.equal(nextSalary('2027-02-01',31),'2027-02-28')
assert.equal(nextSalary('2027-02-28',25),'2027-03-25')
const db={items:[{a:1000,b:'BOG',cur:'GEL',d:'2026-12-18',s:'Milk',c:'Groceries'}],opening:{'BOG:GEL':100000},plans:[{type:'recurring',due:'2026-12-25',cur:'GEL',amount:20000}],reserves:{GEL:10000}}
const result=dailyAllowance(db,'2026-12-18','GEL',80000)
assert.equal(result.balance,99000);assert.equal(result.available,69000);assert.equal(result.remainingDays,14)
assert.equal(result.perDay,4928);assert.equal(budgetScore(result,80000),100)
assert.equal(matchesTransaction(db.items[0],'milk'),true)
assert.equal(createCard('  Student  card ','BOG').name,'Student card')
assert.equal(selectedShare({type:'split',amount:1000,people:3,cur:'GEL'}).share,333)
const vault=await deriveVault('test-passphrase-123')
const packet=await sealVault(vault,'owner-one',{revision:'r',contents:db})
assert.ok(!JSON.stringify(packet).includes('Milk'))
assert.deepEqual((await openVault('test-passphrase-123','owner-one',packet)).payload.contents,db)
await assert.rejects(openVault('test-passphrase-123','owner-two',packet))
await assert.rejects(openVault('wrong-passphrase','owner-one',packet))
console.log('Calendar, salary, allowance, cards, sharing and authenticated encrypted drafts passed')
