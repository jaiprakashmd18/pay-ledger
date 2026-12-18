import {codes,currencyOf} from './currencies.js'
import {wallets,walletBalance,expenses,sum} from './finance.js'
export function calendarDays(month){
 const [y,m]=month.split('-').map(Number),date=new Date(Date.UTC(y,m-1,1)),days=new Date(Date.UTC(y,m,0)).getUTCDate()
 return {offset:(date.getUTCDay()+6)%7,days:Array.from({length:days},(_,i)=>month+'-'+String(i+1).padStart(2,'0'))}
}
export function daysBetween(a,b){return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000)}
export function nextSalary(date,day){
 if(!Number.isInteger(day)||day<1||day>31)return ''
 const [y,m]=date.split('-').map(Number)
 const at=(yy,mm)=>{const first=new Date(Date.UTC(yy,mm-1,1)),last=new Date(Date.UTC(yy,mm,0)).getUTCDate();return first.toISOString().slice(0,7)+'-'+String(Math.min(day,last)).padStart(2,'0')}
 const first=at(y,m);return first>=date?first:at(y,m+1)
}
export function duePlans(plans,date,cur){
 return (plans||[]).filter(p=>p.type==='recurring'&&p.cur===cur&&p.due&&p.due<=date)
}
export function dailyAllowance(db,date,cur,limit){
 const month=date.slice(0,7), {days}=calendarDays(month),end=days.at(-1),remainingDays=daysBetween(date,end)+1
 const items=db.items.filter(x=>x.d<=date),bal=wallets.reduce((a,w)=>a+walletBalance(items,w,cur,db.opening?.[w+':'+cur]||0),0)
 const upcoming=duePlans(db.plans,end,cur).reduce((n,p)=>n+p.amount,0)
 const reserve=Number(db.reserves?.[cur]||0)
 const spent=sum(expenses(items.filter(x=>x.d.startsWith(month)&&currencyOf(x)===cur)))
 const available=Math.max(0,Math.min(bal-upcoming-reserve,limit>0?limit-spent:Infinity))
 const hasBalance=wallets.some(w=>Object.hasOwn(db.opening||{},w+':'+cur))||items.some(x=>currencyOf(x)===cur)
 return {balance:bal,upcoming,reserve,available,perDay:Math.floor(available/remainingDays),remainingDays,spent,hasBalance}
}
export function budgetScore({hasBalance,balance,upcoming,reserve,spent},limit){
 if(!hasBalance||!limit)return null
 const coverage=balance>=upcoming+reserve?50:balance>0&&upcoming+reserve>0?Math.round(50*balance/(upcoming+reserve)):0
 const budget=spent<=limit?50:Math.max(0,Math.round(50*limit/spent))
 return Math.min(100,coverage+budget)
}
export function matchesTransaction(x,query,cardName=''){
 const q=query.trim().toLowerCase()
 return !q||[x.s,x.n,x.c,x.b,x.to,x.d,cardName,currencyOf(x),String(x.a/100)].some(v=>String(v||'').toLowerCase().includes(q))
}
export function cleanName(name){return String(name||'').trim().replace(/\s+/g,' ').slice(0,36)}
export function createCard(name,bank){const label=cleanName(name);if(!label||!['BOG','TBC'].includes(bank))throw Error('Choose a bank and enter a card nickname.');return {id:crypto.randomUUID(),name:label,bank}}
export function selectedShare(plan){
 if(plan?.type!=='split')throw Error('Choose a shared expense.')
 return {name:plan.name,amount:plan.amount,cur:codes.includes(plan.cur)?plan.cur:'GEL',people:plan.people,share:Math.round(plan.amount/plan.people)}
}
