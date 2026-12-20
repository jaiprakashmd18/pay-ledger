import assert from 'node:assert/strict'
import {normalizeAndroidEvent} from './android.js'
const event={id:'a'.repeat(64),bank:'BOG',cur:'GEL',source:'android-notification',cents:1250,capturedAt:Date.now(),merchant:'Carrefour'}
assert.equal(normalizeAndroidEvent(event,'2020-01-01').a,1250)
assert.equal(normalizeAndroidEvent({...event,merchant:'123456789'},'2020-01-01').s,'Bank payment')
assert.equal(normalizeAndroidEvent({...event,source:'other'},'2020-01-01'),null)
assert.equal(normalizeAndroidEvent({...event,cents:-1},'2020-01-01'),null)
import {mergeAndroidEvents} from './android.js'
const base={...event,source:'android-sms',kind:'expense',balances:{GEL:1200,USD:0}}
const sug=()=> 'Other'
const result=mergeAndroidEvents({items:[]},[base,{...base,id:'b'.repeat(64),kind:'deposit',merchant:'Private Name',capturedAt:base.capturedAt+1,balances:{GEL:1700}},{...base,id:'c'.repeat(64),kind:'outgoing',capturedAt:base.capturedAt+2,balances:{GEL:1500}},{...base,id:'d'.repeat(64),source:'android-notification'}],'2020-01-01',sug)
assert.equal(result.next.items.length,1)
assert.equal(result.next.bankReview.length,3)
assert.equal(result.next.bankAlerts['BOG:GEL'].cents,1500)
assert.equal(result.next.bankAlerts['BOG:USD'].cents,0)
assert.equal(result.next.bankReview.find(x=>x.reason==='deposit').s,'Bank deposit')
assert.equal(result.next.bankReview.find(x=>x.reason==='duplicate').a,1250)
assert.equal(mergeAndroidEvents(result.next,[base],'2020-01-01',sug).changed,false)
assert.equal(mergeAndroidEvents(result.next,[{...base,id:'e'.repeat(64),capturedAt:base.capturedAt-1000,balances:{GEL:999}}],'2020-01-01',sug).next.bankAlerts['BOG:GEL'].cents,1500)
assert.equal(normalizeAndroidEvent({...base,bank:'TBC',kind:'deposit'},'2020-01-01'),null)

const already={id:'statement:1',d:normalizeAndroidEvent(base,'2020-01-01').d,a:base.cents,b:base.bank,cur:base.cur,s:'carrefour',kind:'expense',source:'statement'}
assert.equal(mergeAndroidEvents({items:[already]},[base],'2020-01-01',sug).next.bankReview[0].reason,'duplicate')
