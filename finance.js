import {codes,currencyOf} from './currencies.js'
export const wallets=['BOG','TBC','Cash']
export const kindOf=x=>['income','transfer'].includes(x?.kind)?x.kind:'expense'
export const sum=items=>items.reduce((n,x)=>n+x.a,0)
export const expenses=items=>items.filter(x=>kindOf(x)==='expense')
export const income=items=>items.filter(x=>kindOf(x)==='income')
export function walletBalance(items,wallet,cur,opening=0){
 return items.filter(x=>currencyOf(x)===cur).reduce((n,x)=>{
  const k=kindOf(x)
  if(k==='transfer')return n+(x.to===wallet?x.a:0)-(x.b===wallet?x.a:0)
  return n+(x.b===wallet?(k==='income'?x.a:-x.a):0)
 },opening)
}
export function monthlySummary(items,month,cur){
 const rows=items.filter(x=>x.d.startsWith(month)&&currencyOf(x)===cur)
 return {income:sum(income(rows)),expense:sum(expenses(rows)),count:rows.length}
}
export function csvReport(items,displayDate){
 const quote=v=>'"'+String(v??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"'
 return ['Date,Type,Wallet,Destination,Amount,Currency,Merchant,Category,Card,Note',...items.map(x=>[displayDate(x.d),kindOf(x),x.b,x.to,(x.a/100).toFixed(2),currencyOf(x),x.s,x.c,x.cardName,x.n].map(quote).join(','))].join('\r\n')
}
export function excelReport(items,displayDate){
 const xml=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 const rows=[['Date','Type','Wallet','Destination','Amount','Currency','Merchant','Category','Card','Note'],...items.map(x=>[displayDate(x.d),kindOf(x),x.b,x.to,x.a/100,currencyOf(x),x.s,x.c,x.cardName,x.n])]
 return '<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Transactions"><Table>'+rows.map(row=>'<Row>'+row.map(v=>'<Cell><Data ss:Type="'+(typeof v==='number'?'Number':'String')+'">'+xml(v)+'</Data></Cell>').join('')+'</Row>').join('')+'</Table></Worksheet></Workbook>'
}
export function newPlan(type,{name,amount,currency,due,paid=0,people=2,wallet='BOG',direction='lent'}){
 if(!['goal','recurring','debt','split'].includes(type)||!name.trim()||!Number.isSafeInteger(amount)||amount<=0||!codes.includes(currency)||!Number.isSafeInteger(paid)||paid<0||paid>amount||!wallets.includes(wallet))throw Error('Check the plan details.')
 if(type==='split'&&(!Number.isInteger(people)||people<2||people>100))throw Error('Enter 2–100 people.')
 return {id:crypto.randomUUID(),type,name:name.trim().slice(0,100),amount,cur:currency,due,paid,people,wallet,direction}
}
