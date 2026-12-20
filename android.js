// Only sanitized financial fields from the native companion are accepted.
export function normalizeAndroidEvent(e,start){
 if(!e||!(/^[a-f0-9]{64}$/.test(e.id))||!['BOG','TBC'].includes(e.bank)||!['GEL','USD','EUR','GBP'].includes(e.cur)||!['android-sms','android-notification'].includes(e.source)||!Number.isSafeInteger(e.cents)||e.cents<=0||e.cents>100000000||!Number.isSafeInteger(e.capturedAt)||e.capturedAt<Date.parse(start+'T00:00:00+04:00')||e.capturedAt>Date.now()+300000)return null;
 const type=e.kind??'expense';
 if(!['expense','deposit','outgoing'].includes(type)||type!=='expense'&&e.bank!=='BOG')return null;
 const balances={};
 if(e.bank==='BOG'&&e.source==='android-sms'&&e.balances&&typeof e.balances==='object'){
  for(const c of ['GEL','USD','EUR','GBP'])if(Number.isSafeInteger(e.balances[c])&&e.balances[c]>=0&&e.balances[c]<=100000000000)balances[c]=e.balances[c];
 }
 const s=typeof e.merchant==='string'&&/^[\p{L}\p{M} .&'_-]{2,60}$/u.test(e.merchant)?e.merchant:'Bank payment';
 return {id:'android:'+e.id,a:e.cents,b:e.bank,cur:e.cur,s:type==='deposit'?'Bank deposit':type==='outgoing'?'Outgoing transfer':s,n:'',d:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tbilisi'}).format(new Date(e.capturedAt)),kind:'expense',source:e.source,capturedAt:e.capturedAt,bankEventKind:type,balances};
}
// Keep bank-reported snapshots separate from transaction-calculated balances.
export function mergeAndroidEvents(db,events,start,suggest){
 const items=[...db.items],review=[...(db.bankReview||[])],alerts={...(db.bankAlerts||{})};
 const handled=new Set([...(db.bankHandled||[]),...items.map(x=>x.id),...review.map(x=>x.id)]);
 const ids=[],recent=[...(db.bankHandled||[])];let changed=false;
 for(const e of events){
  const x=normalizeAndroidEvent(e,start);if(!x)continue;
  ids.push(e.id);
  if(handled.has(x.id))continue;
  for(const [code,cents] of Object.entries(x.balances)){
   const key=x.b+':'+code;
   if(!alerts[key]||alerts[key].capturedAt<x.capturedAt){alerts[key]={cents,capturedAt:x.capturedAt};changed=true}
  }
  const {bankEventKind,balances,...row}=x;
  const twin=bankEventKind==='expense'&&items.some(y=>y.b===row.b&&y.cur===row.cur&&y.a===row.a&&typeof y.s==='string'&&y.s.trim().toLowerCase()===row.s.trim().toLowerCase()&&(y.source?.startsWith('android-')&&y.source!==row.source&&Math.abs(y.capturedAt-row.capturedAt)<90000||y.source==='statement'&&y.d===row.d));
  row.c=suggest(row.s,'');
  if(bankEventKind!=='expense'||twin)review.unshift({...row,reason:twin?'duplicate':bankEventKind});
  else items.unshift(row);
  handled.add(row.id);recent.push(row.id);changed=true;
 }
 return {next:changed?{...db,items,bankReview:review,bankAlerts:alerts,bankHandled:recent.slice(-2000)}:db,ids,changed};
}
export function nativeRequest(action,owner='',extra={}){
 const bridge=window.PayLedgerNative;if(!bridge)return Promise.reject(Error('Not Android'));
 return new Promise((resolve,reject)=>{
  const requestId=crypto.randomUUID();
  const timer=setTimeout(()=>{bridge.removeEventListener('message',listener);reject(Error('Native request timed out'))},5000);
  function listener(event){let r;try{r=JSON.parse(event.data)}catch{return}if(r.requestId!==requestId)return;clearTimeout(timer);bridge.removeEventListener('message',listener);r.ok?resolve(r):reject(Error('Native request failed'))}
  bridge.addEventListener('message',listener);
  try{bridge.postMessage(JSON.stringify({action,owner,requestId,...extra}))}catch(e){clearTimeout(timer);bridge.removeEventListener('message',listener);reject(e)}
 });
}
