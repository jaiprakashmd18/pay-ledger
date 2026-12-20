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
 seen.add(signature);result.push({x,duplicate,possible,inferred:!get('type'),review:get('review').slice(0,150),line:i+2})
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

// BOG English card statement, A4, Date / Details / GEL / USD / EUR / GBP.
// PDF.js extraction order is not row order; use text geometry and validate the table.
export function bogStatementToCsv(pages){
 const rows=[],issues=[];let matched=false,total=0,excluded=0;
 const esc=s=>'"'+String(s).replaceAll('"','""')+'"';
 const labelPattern=/^(Payment|Incoming Transfer|Outgoing Transfer|Credit Funds|Income)\s*-\s*Amount:?\s*(GEL|USD|EUR|GBP)\s*([\d.]+)/i;
 for(const [page,raw] of pages.entries()){
  const items=raw.filter(i=>typeof i.str==='string'&&i.str.trim()&&i.transform?.length>=6).map(i=>({s:i.str.trim(),x:i.transform[4],y:i.transform[5],w:i.width||0}));
  const h=items.find(i=>i.s==='Date'&&i.x<80&&items.some(j=>j.s==='Details'&&Math.abs(j.y-i.y)<3)&&codes.every(c=>items.some(j=>j.s===c&&Math.abs(j.y-i.y)<3&&j.x>390)));
  if(!h){issues.push('Page '+(page+1)+': statement header not recognised');continue}matched=true;
  const columns=codes.map(c=>items.find(j=>j.s===c&&Math.abs(j.y-h.y)<3&&j.x>390)).map(j=>j.x+j.w/2);
  const anchors=items.filter(i=>i.x<100&&i.y<h.y&&/^\d{2}\/\d{2}\/\d{4}$/.test(i.s)).sort((a,b)=>b.y-a.y);
  for(const [index,d] of anchors.entries()){
   total++;
   const detail=items.find(i=>i.x>=100&&i.x<390&&Math.abs(i.y-d.y)<4&&labelPattern.test(i.s));
   const amounts=items.filter(i=>i.x>=390&&Math.abs(i.y-d.y)<4&&/^[+-]?\d+(?:\.\d{1,2})?$/.test(i.s));
   if(!detail||amounts.length!==1){issues.push('Page '+(page+1)+', row '+(index+1)+': unclear transaction fields');continue}
   const m=labelPattern.exec(detail.s),v=amounts[0],cur=codes[columns.reduce((best,x,k)=>Math.abs(x-v.x-v.w/2)<Math.abs(columns[best]-v.x-v.w/2)?k:best,0)];
   let a;try{a=decimalCents(v.s.replace(/^[+-]/,''))}catch{issues.push('Invalid amount on page '+(page+1));continue}
   if(!a||cur!==m[2].toUpperCase()){issues.push('Currency or zero amount on page '+(page+1));continue}
   const continuation=items.filter(i=>i.x>=100&&i.x<390&&i.y<=detail.y+0.5&&i.y>(anchors[index+1]?.y??0)+4).sort((a,b)=>b.y-a.y||a.x-b.x).map(i=>i.s).join(' ');
   // Own-account savings and currency conversion cannot be safely represented as income/expense.
   if(/Foreign Exchange|Funds transfer from electronic till to the deposit/i.test(continuation)){excluded++;continue}
   const negative=v.s.startsWith('-'),kind=negative?'expense':'income',type=m[1].toLowerCase();
   if((['incoming transfer','credit funds','income'].includes(type)&&negative)||(['payment','outgoing transfer'].includes(type)&&!negative)){issues.push('Unexpected direction on page '+(page+1));continue}
   const merchant=/Merchant:\s*([^,;]+)/i.exec(continuation)?.[1]?.trim();
   let name=type==='payment'?(merchant||'Card payment'):type==='incoming transfer'?'Incoming transfer':type==='outgoing transfer'?'Outgoing transfer':type==='credit funds'?'Card credit':'Bank deposit';
   const review=type==='incoming transfer'||type==='outgoing transfer'||type==='income'||type==='credit funds'||/P2P|6012/.test(continuation)?'Check whether this is a transfer or refund':'';
   let reason=review;
   if(Math.round(Number(m[3])*100)!==a){name='Card adjustment';reason='Posted amount differs from original transaction amount; verify adjustment'}
   // Avoid names, card/account references, and other identifiers from statement metadata.
   name=name.replace(/\b\d{5,}\b/g,'').trim().slice(0,100)||'Bank transaction';
   rows.push([d.s,(a/100).toFixed(2),cur,esc(name),kind,'BOG',esc(reason)].join(','));
  }
 }
 return {matched,total,excluded,issues,count:rows.length,csv:['Date,Amount,Currency,Merchant,Type,Wallet,Review',...rows].join('\n')};
}

// TBC Georgian landscape account statement. Currency is account-level, not POS description currency.
export function tbcStatementToCsv(pages){
 const rows=[],issues=[];let matched=false,total=0,excluded=0,cur='',previous=null;const esc=s=>'"'+String(s).replaceAll('"','""')+'"';
 for(const [page,raw] of pages.entries()){
  const a=raw.filter(i=>typeof i.str==='string'&&i.str.trim()&&i.transform?.length>=6).map(i=>({s:i.str.trim(),x:i.transform[4],y:i.transform[5]}));
  const h=a.find(i=>i.s==='თარიღი'&&i.x<100&&['დანიშნულება','გასული','შემოსული','ბალანსი'].every(s=>a.some(j=>j.s===s&&Math.abs(j.y-i.y)<3)));
  if(!h){issues.push('Page '+(page+1)+': TBC header not recognised');continue}matched=true;
  const opening=a.find(i=>i.s==='საწყისი ნაშთი');
  if(opening){
   const cells=a.filter(i=>Math.abs(i.y-opening.y)<3&&i.x>opening.x+100&&i.x<450),code=cells.find(i=>codes.includes(i.s));
   const value=cells.find(i=>/^-?\d+(?:[.,]\d{1,2})?$/.test(i.s));
   if(code)cur=code.s;if(value)previous=Math.round(Number(value.s.replace(',','.'))*100)
  }
  if(!cur){issues.push('Page '+(page+1)+': account currency not recognised');continue}
  const debit=a.find(i=>i.s==='გასული'&&Math.abs(i.y-h.y)<3),credit=a.find(i=>i.s==='შემოსული'&&Math.abs(i.y-h.y)<3),balance=a.find(i=>i.s==='ბალანსი'&&Math.abs(i.y-h.y)<3);
  const left=debit.x-20,mid=(debit.x+credit.x)/2+12,right=balance.x-9;
  const anchors=a.filter(i=>i.x<100&&i.y<h.y&&/^\d{2}\/\d{2}\/\d{4}$/.test(i.s)).sort((x,y)=>y.y-x.y);
  for(const [index,d] of anchors.entries()){
   total++;const r=a.filter(i=>Math.abs(i.y-d.y)<3),values=r.filter(i=>i.x>=left&&i.x<right&&/^\d+(?:[.,]\d{1,2})?$/.test(i.s)),bal=r.find(i=>i.x>=right&&/^-?\d+(?:[.,]\d{1,2})?$/.test(i.s)),description=r.find(i=>i.x>=100&&i.x<350);
   if(values.length!==1||!bal||!description){issues.push('Page '+(page+1)+', row '+(index+1)+': unclear movement');previous=null;continue}
   let amount;try{amount=decimalCents(values[0].s.replace(',','.'))}catch{issues.push('Invalid TBC amount on page '+(page+1));previous=null;continue}
   const out=values[0].x<mid,balanceCents=Math.round(Number(bal.s.replace(',','.'))*100),reconciles=previous===null||previous+(out?-amount:amount)===balanceCents;previous=balanceCents;
   if(!amount||!reconciles){issues.push('Page '+(page+1)+', row '+(index+1)+': running balance mismatch');continue}
   const text=description.s;const more=a.filter(i=>i.x>=100&&i.x<370&&i.y<=d.y+1&&i.y>(anchors[index+1]?.y??0)+3).sort((x,y)=>y.y-x.y||x.x-y.x).map(i=>i.s).join(' ');
   if(/Currency exchange|Transfer to own account|Transfer between your accounts|დეპოზიტზე თანხის ჩარიცხვა/i.test(more)){excluded++;continue}
   const pos=/^POS(?: wallet)?\s*-\s*([^,;]+)/i.exec(text);
   let name=pos?pos[1].trim():/Private transfer|პირადი გადარიცხვა/i.test(text)?(out?'Outgoing transfer':'Incoming transfer'):'Bank movement';
   let review=!pos||!out||/P2P|6012|თანხის განაღდება/i.test(more)?'Check whether this is a transfer, cash movement or refund':'';
   name=name.replace(/\b\d{5,}\b/g,'').trim().slice(0,100)||'Bank transaction';
   rows.push([d.s,(amount/100).toFixed(2),cur,esc(name),out?'expense':'income','TBC',esc(review)].join(','));
  }
 }
 return {matched,total,excluded,issues,count:rows.length,csv:['Date,Amount,Currency,Merchant,Type,Wallet,Review',...rows].join('\n')};
}
