import assert from 'node:assert/strict'
import {displayDate,parseDisplayDate,formatDateInput,shiftMonth} from './dates.js'
assert.equal(displayDate('2026-12-18'),'18/12/2026')
assert.equal(parseDisplayDate('18/12/2026'),'2026-12-18')
assert.equal(parseDisplayDate('29/02/2028'),'2028-02-29')
for (const date of ['29/02/2027','31/04/2027','00/12/2026','18/13/2026','18/12/26','2026-12-18','']) assert.equal(parseDisplayDate(date),'')
assert.equal(formatDateInput('18122026'),'18/12/2026')
assert.equal(formatDateInput('18/12/'),'18/12')
assert.equal(shiftMonth('2026-12',1),'2027-01')
assert.equal(shiftMonth('2027-01',-1),'2026-12')
console.log('Date conversion, leap years, invalid dates and month navigation passed')
