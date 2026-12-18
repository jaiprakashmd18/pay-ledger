import assert from 'node:assert/strict'
import {normalizeAndroidEvent} from './android.js'
const event={id:'a'.repeat(64),bank:'BOG',cur:'GEL',source:'android-notification',cents:1250,capturedAt:Date.now(),merchant:'Carrefour'}
assert.equal(normalizeAndroidEvent(event,'2020-01-01').a,1250)
assert.equal(normalizeAndroidEvent({...event,merchant:'123456789'},'2020-01-01').s,'Bank payment')
assert.equal(normalizeAndroidEvent({...event,source:'other'},'2020-01-01'),null)
assert.equal(normalizeAndroidEvent({...event,cents:-1},'2020-01-01'),null)
