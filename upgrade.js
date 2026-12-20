import {codes,currencyOf} from './currencies.js'
import {expenses,kindOf,sum,wallets} from './finance.js'
import {calendarDays,daysBetween} from './intelligence.js'
import {parseDisplayDate,displayDate} from './dates.js'
export function decimalCents(raw,max=100000000){
 const s=String(raw??'').trim();if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(s))throw Error('Enter a nonnegative number with up to two decimal places.')
 const n=Math.round(Number(s)*100);if(n>max)throw Error('Amount is too large.');return n
}
export function salaryEstimate(raw){
 const mins=k=>decimalCents(raw[k],74400)
 const day=mins('dayHours'),night=mins('nightHours'),overtime=mins('overtimeHours'),target=mins('targetHours');
 if(day+night+overtime>74400)throw Error('Total hours cannot exceed 744 in one month.')
 const rates=['dayRate','nightRate','overtimeRate'].map(k=>decimalCents(raw[k],1000000)),bonus=decimalCents(raw.bonus);
 const gross=Math.round((day*rates[0]+night*rates[1]+overtime*rates[2])/100)+bonus;
 return {gross,hours:(day+night+overtime)/100,target:target/100,remaining:Math.max(0,target-day-night-overtime)/100}
}
export function periodReport(items,date,cur,days=7){
 const start=new Date(Date.parse(date+'T00:00:00Z')-(days-1)*86400000).toISOString().slice(0,10)
 const rows=items.filter(x=>x.d>=start&&x.d<=date&&currencyOf(x)===cur)
 return {start,end:date,spent:sum(expenses(rows)),income:sum(rows.filter(x=>kindOf(x)==='income')),count:rows.length}
}
export function spendingForecast(items,month,date,cur,firstDate){
 if(month!==date.slice(0,7))return null
 const end=calendarDays(month).days.at(-1),begin=firstDate>month+'-01'?firstDate:month+'-01',elapsed=daysBetween(begin,date)+1
 if(elapsed<7)return null
 const rows=expenses(items.filter(x=>currencyOf(x)===cur&&x.d>=begin&&x.d<=date))
 if(!rows.length)return null
 const spent=sum(rows),remaining=daysBetween(date,end)
 return {spent,elapsed,remaining,projected:spent+Math.round(spent/elapsed*remaining)}
}
export function recurringCandidates(items){
 const groups=new Map()
 for(const x of expenses(items)){if(!x.s||/^(apple pay|bank payment|outgoing transfer)$/i.test(x.s))continue;const key=String(x.s||'').trim().toLowerCase()+'|'+currencyOf(x)+'|'+x.a+'|'+x.b;const g=groups.get(key)||{name:x.s,cur:currencyOf(x),amount:x.a,months:new Set()};g.months.add(x.d.slice(0,7));groups.set(key,g)}
 return [...groups.values()].filter(g=>g.months.size>=2).sort((a,b)=>b.months.size-a.months.size).slice(0,8)
}
// CSV parser: strict delimiters, escaped quotes, no formula evaluation.
export function parseCsv(text){
 if(typeof text!=='string'||text.length>200000)throw Error('Choose a CSV or pasted text under 200 KB.')
 const rows=[];let row=[],cell='',quoted=false,closed=false
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}else cell+=c;continue}
 if(c===','||c==='\n'||c==='\r'){row.push(cell);cell='';closed=false;if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;if(row.some(v=>v.trim()))rows.push(row);row=[]}continue}
 if(closed)throw Error('Unexpected characters after a quoted field.')
 if(c==='"'){if(cell)throw Error('Invalid CSV quotes.');quoted=true}else cell+=c
 }
 if(quoted)throw Error('Unclosed CSV quotation.');row.push(cell);if(row.some(v=>v.trim()))rows.push(row);return rows
}
export function statementRows(text,bank,start,today,existing=[],suggest=()=> 'Other'){
 if(!wallets.includes(bank))throw Error('Select a wallet.')
 const rows=parseCsv(text.replace(/^\uFEFF/,''));if(rows.length<2||rows.length>501)throw Error('Include a header and 1–500 transactions.')
 const headers=rows.shift().map(x=>x.trim().toLowerCase());if(new Set(headers).size!==headers.length)throw Error('Duplicate CSV headers.')
 const index=k=>headers.indexOf(k),required=['date','amount','currency','merchant'];if(required.some(k=>index(k)<0))throw Error('Required columns: Date, Amount, Currency, Merchant. Optional: Type (expense/income/transfer), Wallet and Destination.')
 const key=x=>[x.d,x.a,x.b,currencyOf(x),kindOf(x),x.to||'',String(x.s||'').trim().toLowerCase()].join('|')
 const seen=new Set(existing.map(key));const result=[]
 for(let i=0;i<rows.length;i++){const r=rows[i],get=k=>(r[index(k)]||'').trim();try{
 if(r.length!==headers.length)throw Error('Wrong number of columns.')
 const rawDate=get('date'),d=parseDisplayDate(rawDate.includes('/')?rawDate:displayDate(rawDate));if(!d||d<start||d>today)throw Error('Date outside supported ledger range.')
 const raw=get('amount'),signed=raw.startsWith('-'),amount=decimalCents(signed?raw.slice(1):raw);if(!amount)throw Error('Amount must be nonzero.')
 const cur=get('currency').toUpperCase(),kind=get('type').toLowerCase()||(signed?'expense':'income');if(!codes.includes(cur)||!['income','expense','transfer'].includes(kind)||signed&&kind!=='expense')throw Error('Invalid currency or type.')
 const b=get('wallet')||bank,to=get('destination');if(!wallets.includes(b)||kind==='transfer'&&(!wallets.includes(to)||to===b))throw Error('Invalid wallet or transfer destination.')
 const s=get('merchant');if(!s||s.length>100||/[\u0000-\u001f]/.test(s))throw Error('Invalid merchant.')
 const x={d,a:amount,b,cur,s,kind,n:'',c:suggest(s,''),source:'statement',...(kind==='transfer'?{to}:{})};const signature=key(x),duplicate=seen.has(signature),possible=existing.some(y=>y.d===d&&y.a===amount&&y.b===b&&currencyOf(y)===cur&&kindOf(y)===kind);
 seen.add(signature);result.push({x,duplicate,possible,inferred:!get('type'),line:i+2})
 }catch(e){result.push({line:i+2,error:e.message})}}
 return result
}

// Recognise only explicit signed transaction rows in extracted PDF text.
// Unrecognized rows remain visible as extracted text; never guess column meanings.
export function pdfRowsToCsv(text){
 const escape=s=>'"'+String(s).replaceAll('"','""')+'"';
 const rows=[];
 for(const line of text.split(/\r?\n/)){
  const m=/^\s*(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\s+([+-]\d{1,8}(?:\.\d{1,2})?)\s+(GEL|USD|EUR|GBP)\s+(.{1,100})$/i.exec(line);
  if(!m||/[\d]{5,}|\*{3,}/.test(m[4]))continue;
  rows.push([m[1],m[2].replace(/^\+/,''),m[3].toUpperCase(),escape(m[4].trim()),m[2].startsWith('-')?'expense':'income'].join(','));
 }
 return {count:rows.length,csv:['Date,Amount,Currency,Merchant,Type',...rows].join('\n')}
}
