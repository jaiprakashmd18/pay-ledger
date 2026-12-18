// Only sanitized financial fields from the native companion are accepted.
export function normalizeAndroidEvent(e,start){
 if(!e||!(/^[a-f0-9]{64}$/.test(e.id))||!['BOG','TBC'].includes(e.bank)||!['GEL','USD','EUR','GBP'].includes(e.cur)||!['android-sms','android-notification'].includes(e.source)||!Number.isSafeInteger(e.cents)||e.cents<=0||e.cents>100000000||!Number.isSafeInteger(e.capturedAt)||e.capturedAt<Date.parse(start+'T00:00:00+04:00')||e.capturedAt>Date.now()+300000)return null;
 const s=typeof e.merchant==='string'&&/^[\p{L}\p{M} .&'_-]{2,60}$/u.test(e.merchant)?e.merchant:'Bank payment';
 return {id:'android:'+e.id,a:e.cents,b:e.bank,cur:e.cur,s,n:'',d:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tbilisi'}).format(new Date(e.capturedAt)),kind:'expense',source:e.source,capturedAt:e.capturedAt};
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
