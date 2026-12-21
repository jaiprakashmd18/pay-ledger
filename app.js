import {workbookToCsv} from './workbook.js'
import {salaryEstimate,periodReport,spendingForecast,recurringCandidates,statementRows,pdfRowsToCsv,bogStatementToCsv,tbcStatementToCsv} from './upgrade.js'
import {mergeAndroidEvents,nativeRequest} from './android.js'
import {createClient} from '@supabase/supabase-js'
import {displayDate,parseDisplayDate,formatDateInput,shiftMonth} from './dates.js'
import {currencies,codes,currencyOf,moneyFor,budgetKey,totalsFor,walletValue} from './currencies.js'
import {calendarDays,daysBetween,nextSalary,dailyAllowance,budgetScore,matchesTransaction,cleanName,createCard,selectedShare} from './intelligence.js'
import {deriveVault,sealVault,openVault} from './vault.js'
import {wallets,kindOf,sum,expenses,income,walletBalance,monthlySummary,csvReport,excelReport,newPlan} from './finance.js'

const $=id=>document.getElementById(id);
const names=['month','editor','payment','memo','shop','amt','bank','day','cat','remove','warn','guide','filter','list'];
const [month,editor,payment,memo,shop,amt,bank,day,cat,remove,warn,guide,filter,list]=names.map($);
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tbilisi'}).format(new Date()),start='2026-12-18',importStart='2000-01-01',money=n=>moneyFor(n,viewCurrency);
let viewCurrency='GEL', lastBalance=null, balanceFrame=0;
let db,active,manual,test,revision,busy=false,reviewId;
const main=document.querySelector('main'),loading=$('loading');
let client,user,aiReady=false,passkeysReady=false,unsynced=false,activePage='home'
let selectedDay='',receiptDraft='',receiptBusy=false,receiptGeneration=0,editingCard='',vault=null,vaultMode='enable'
const login=$('login'),notice=$('notice')
const androidApp=Boolean(window.PayLedgerNative)||/PayLedgerAndroid\//.test(navigator.userAgent||'');
let authBusy=false;
const currency=$('currency'),budgetDialog=$('budgetDialog')
function setTheme(theme){
 document.documentElement.dataset.theme=theme==='oled'?'dark':theme;document.documentElement.dataset.oled=String(theme==='oled');
 for(const b of document.querySelectorAll('.theme-toggle')){
  b.querySelector('.theme-icon').textContent=theme!=='light'?'☀':'☾';
  b.querySelector('.theme-label').textContent=theme!=='light'?'Light':'Dark';
  b.setAttribute('aria-label',theme!=='light'?'Switch to light theme':'Switch to dark theme');
 }
 if($('themeChoice'))$('themeChoice').value=theme;try{localStorage.setItem('pay-ledger-theme',theme)}catch{}
}
let theme='light';
try{theme=localStorage.getItem('pay-ledger-theme')|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch{}
setTheme(['dark','oled'].includes(theme)?theme:'light');
document.querySelectorAll('.theme-toggle').forEach(b=>b.onclick=()=>setTheme(document.documentElement.dataset.theme!=='light'?'light':'dark'));

async function read(){
 const {data:{user:current},error}=await client.auth.getUser()
 if(error||!current||current.id!==user.id)throw Error()
 const query=()=>client.from('ledgers').select('contents,revision').eq('owner',user.id).maybeSingle()
 let result=await query()
 if(!result.data&&!result.error){
  const created=await client.from('ledgers').insert({owner:user.id})
  if(created.error&&created.error.code!=='23505')throw created.error
  result=await query()
 }
 if(result.error||!result.data)throw Error()
 return {data:result.data.contents,revision:result.data.revision,email:user.email}
}
function lock(){
 document.querySelectorAll('dialog[open]').forEach(d=>d.close())
 main.hidden=true;loading.hidden=false
 loading.innerHTML='Unable to verify your ledger. Check your connection and sign in again.<br><a href="/">Reopen</a> <button id="exit">Sign out</button>'
 $('exit').onclick=logout
}
async function logout(){
 if(unsynced&&!confirm(vault?'Encrypted changes remain on this device. Sign out?':'Unsynced changes will be lost. Sign out anyway?'))return
 if(window.PayLedgerNative)await nativeRequest('unbind').catch(()=>{});unsynced=false;vault=null;main.hidden=true
 const {error}=await client.auth.signOut({scope:'local'})
 if(error){lock();return}
 location.replace('/')
}
async function persist(){
 if(readDraft()&&!unsynced&&!vault){alert('Recover or delete your encrypted pending draft in Profile before making new changes. This new change was not saved.');location.reload();return false}
 busy=true;main.inert=true;document.querySelectorAll('dialog').forEach(d=>d.inert=true);$('sync').textContent='Saving…'
 try{
 if(navigator.onLine===false){unsynced=true;await storeEncryptedDraft();showOffline();$('sync').textContent=vault?'Offline · encrypted draft storage enabled':'Offline · changes in this tab only. Keep it open.';return true}
 const next=crypto.randomUUID()
 const result=await client.from('ledgers').update({revision:next,contents:db}).eq('owner',user.id).eq('revision',revision).select('revision').single()
 if(result.error||result.data?.revision!==next)throw Error()
 revision=next;if(unsynced&&vault&&readDraft()?.salt===vault.salt)clearEncryptedDraft();unsynced=false;showOffline();$('sync').textContent='Saved to your private account'
 return true
 }catch{if(unsynced)await storeEncryptedDraft();lock();alert('Changes could not be confirmed. Reopen and check your ledger before retrying.');return false}
 finally{busy=false;main.inert=false;document.querySelectorAll('dialog').forEach(d=>d.inert=false)}
}
async function startSession(){
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);
 let r;try{r=await fetch('/api/config',{cache:'no-store',signal:controller.signal})}finally{clearTimeout(timer)}
 if(!r.ok)throw Error()
 const config=await r.json()
 client=createClient(config.url,config.key,{auth:{flowType:'pkce',detectSessionInUrl:false,persistSession:true,autoRefreshToken:true}})
 aiReady=config.ai;passkeysReady=config.passkeys===true; $('ai').hidden=!aiReady; $('askClaude').disabled=!aiReady;$('scanReceipt').disabled=!aiReady; $('claudeStatus').textContent=aiReady?'Claude is configured. Access may be restricted by the owner.':'Claude needs a server API key. Contact the owner.'; $('passkeyLogin').hidden=!passkeysReady||!window.PublicKeyCredential;$('passkeyRegister').hidden=!passkeysReady||!window.PublicKeyCredential; if(passkeysReady)$('passkeyStatus').textContent='Register a supported passkey on this device.'
 client.auth.onAuthStateChange((event,session)=>{
  if(user&&session?.user.id!==user.id){main.hidden=true;if(window.PayLedgerNative)nativeRequest('unbind').finally(()=>location.replace('/')).catch(()=>{});else location.replace('/')}
 })
 const params=new URLSearchParams(location.search)
 const code=params.get('code')
 if(code||params.has('error')||location.hash.startsWith('#error=')){
  history.replaceState(null,'',location.pathname)
  const result=code?await client.auth.exchangeCodeForSession(code,{flowId:params.get('sb_flow_id')||undefined}):null
  if(!result||result.error||!result.data.session){
   loading.hidden=true;login.hidden=false
   notice.textContent='This link could not be used. If you verified your email, sign in. For password recovery, request a fresh link and open it in the same browser.'
   return
  }
  if(result.data.redirectType==='recovery'){
   loading.hidden=true;$('reset').hidden=false
   recoveryUser=result.data.user.id
   return
  }
 }
 const {data:{session}}=await client.auth.getSession()
 if(!session){if(window.PayLedgerNative)await nativeRequest('unbind').catch(()=>{});loading.hidden=true;login.hidden=false;return}
 user=session.user
 await init()
}
let recoveryUser
$('cancelReset').onclick=logout
$('reset').onsubmit=async e=>{
 e.preventDefault()
 const status=$('resetStatus'),pass=$('newPass').value
 if(pass!==$('confirmPass').value){status.textContent='Passwords do not match.';return}
 $('reset').inert=true
 try{
  const current=await client.auth.getUser()
  if(!recoveryUser||current.data.user?.id!==recoveryUser)throw Error('Session changed. Request a new reset link.')
  const {error}=await client.auth.updateUser({password:pass})
  if(error)throw error
  $('reset').reset();$('reset').hidden=true
  await client.auth.signOut({scope:'local'})
  login.hidden=false;notice.textContent='Password saved. Sign in with your new password.'
 }catch(err){status.textContent=err.message}
 finally{$('reset').inert=false}
}
async function emailLink(recover){
 if(!client||authBusy)return;
 if(androidApp&&recover){
  notice.textContent='Password recovery must start in Chrome. Open pay-ledger-rosy.vercel.app in Chrome, request a fresh reset link there, then return to this app and sign in with the new password.';
  if(window.PayLedgerNative)await nativeRequest('openBrowser').catch(()=>{});
  return;
 }
 const email=$('email').value.trim().toLowerCase()
 if(!$('email').reportValidity())return
 login.inert=true;notice.textContent='Requesting link…'
 try{
  const url=location.origin+'/'
  const {error}=recover?await client.auth.resetPasswordForEmail(email,{redirectTo:url}):await client.auth.resend({type:'signup',email,options:{emailRedirectTo:url}})
  if(error)throw error
  notice.textContent='If eligible, you’ll receive an email. Open the newest link in this same browser on this device.'
 }catch(err){notice.textContent=err.status===429?'Too many emails requested. Wait before trying again.':err.message}
 finally{login.inert=false}
}
$('forgot').onclick=()=>emailLink(true)
$('resend').onclick=()=>emailLink(false)
login.onsubmit=async e=>{
 e.preventDefault()
 if(!client||authBusy)return;
 const signup=e.submitter===$('join')
 const values={email:$('email').value.trim().toLowerCase(),password:$('password').value}
 if(signup&&values.password.length<8){notice.textContent='Use at least 8 characters for a new account.';return}
 authBusy=true;login.inert=true;$('enter').disabled=$('join').disabled=true;notice.textContent='Please wait…'
 try{
 const {data,error}=signup?await client.auth.signUp({...values,options:{emailRedirectTo:location.origin+'/'}}):await client.auth.signInWithPassword(values)
 if(error)throw error
 if(!data.session){notice.textContent='Check your email to confirm your account, then sign in.';return}
 if(androidApp){
  // The session returned by the authenticated request is already valid. Do not reload
  // the WebView before opening the ledger (a reload can lose a just-saved session).
  user=data.session.user;login.hidden=true;loading.hidden=false;notice.textContent='';
  await init();
 }else{login.hidden=true;location.reload()}
 }catch(err){
  notice.textContent=err.code==='invalid_credentials'?'Email or password did not match. Check the registered email or use Forgot password.':err.code==='email_not_confirmed'?'Confirm your email before signing in. Use Resend verification if needed.':err.status===429?'Too many attempts. Wait a moment before retrying.':/fetch|network|timeout/i.test(err.message||'')?'Cannot reach the account service. Check your internet connection and retry.':err.message||'Sign-in failed.';
 }
 finally{authBusy=false;login.inert=false;$('enter').disabled=$('join').disabled=false;$('password').value=''}
}
$('logout').onclick=logout
$('ai').onclick=async()=>{
 const merchant=shop.value.trim()
 if(!merchant)return warn.textContent='Enter a merchant first.'
 if(!confirm('Send only this merchant name to Claude (Anthropic) for a category suggestion?'))return
 $('ai').disabled=true
 try{
 const {data:{session}}=await client.auth.getSession()
 const res=await fetch('/api/category',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({merchant})})
 if(!res.ok)throw Error()
 const {category}=await res.json()
 if(shop.value.trim()===merchant&&editor.open){cat.value=category;manual=true}
 }catch{warn.textContent='Claude is unavailable. You can still choose a category.'}
 finally{$('ai').disabled=false}
}
month.min=start.slice(0,7);month.value=today().slice(0,7);
const monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];
function renderMonthControl(){const [y,m]=month.value.split('-');$('monthLabel').textContent=monthNames[Number(m)-1]+' '+y;$('monthPicker').setAttribute('aria-label','Choose month, '+$('monthLabel').textContent);$('prevMonth').disabled=month.value<=month.min;$('nextMonth').disabled=month.value>='9999-12';$('currentMonth').hidden=month.value===today().slice(0,7)}
renderMonthControl();
$('todayLabel').textContent='Today · '+displayDate(today());
day.oninput=()=>{day.value=formatDateInput(day.value);day.setCustomValidity('')};
const seeds={Groceries:'carrefour spar nikora goodwill fresco vegetables milk eggs bread groceries fruit meat',Dining:'wolt glovo restaurant cafe coffee pizza lunch burger dinner mcdonalds',Transport:'bolt taxi metro bus transport petrol fuel',Shopping:'zara clothing shoes temu mall',Health:'psp aversi pharmacy medicine',Bills:'magticom silknet internet rent utilities',Education:'seu tuition university books',Other:''};
for(let c in seeds)cat.add(new Option(c,c));
function categoryNames(){return [...new Set([...Object.keys(seeds),...(db?.customCategories||[]),...(db?.items||[]).map(x=>x.c).filter(Boolean)])]}
function refreshCategories(){const old=cat.value;cat.replaceChildren();for(const c of categoryNames())cat.add(new Option(c,c));if(categoryNames().includes(old))cat.value=old}
function cardName(id){return (db?.cards||[]).find(x=>x.id===id)?.name||''}
function refreshCardChoices(selected=''){
 const choice=$('cardChoice');choice.replaceChildren(new Option('Unspecified',''));
 const cards=(db?.cards||[]).filter(x=>x.bank===bank.value&&(!x.archived||x.id===selected));
 for(const c of cards)choice.add(new Option(c.name+(c.archived?' (archived)':''),c.id));
 choice.value=cards.some(x=>x.id===selected)?selected:'';$('cardLabel').hidden=!cards.length||$('transactionKind').value==='transfer';
}

function suggest(s,n){
const tokenize=x=>new Set(x.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]);
const a=tokenize(s+' '+n);let best=0,out='Other';
function score(t,c,w){let b=tokenize(t),v=w*[...b].filter(k=>a.has(k)).length/Math.sqrt(b.size||1);if(v>best){best=v;out=c}}
for(let c in seeds)score(seeds[c],c,1);
for(let x of db?.items||[])if(x.id!==active&&kindOf(x)==='expense'&&typeof x.c==='string'&&x.c&&x.s){if(s.trim()&&x.s.trim().toLowerCase()===s.trim().toLowerCase())return x.c;score(x.s+' '+x.n,x.c,1.5);}
return out}
function cents(v){v=v.trim().replace(',','.');return /^\d{1,8}(\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):0}
function showBalance(value){
 const node=$('balanceTotal'),format=v=>moneyFor(Math.round(v),viewCurrency),previous=lastBalance;lastBalance={value,cur:viewCurrency};
 node.setAttribute('aria-label',format(value));
 if(balanceFrame&&window.cancelAnimationFrame)window.cancelAnimationFrame(balanceFrame);
 node.textContent=format(value);
 if(!previous||previous.cur!==viewCurrency||previous.value===value||main.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches||!window.requestAnimationFrame)return;
 const began=window.performance.now(),cur=viewCurrency;
 function step(now){if(viewCurrency!==cur)return;const t=Math.min(1,(now-began)/360);node.textContent=format(previous.value+(value-previous.value)*(1-(1-t)**3));if(t<1)balanceFrame=window.requestAnimationFrame(step);else balanceFrame=0}
 balanceFrame=window.requestAnimationFrame(step);
}
function haptic(){if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof navigator.vibrate==='function')navigator.vibrate(8)}
function ledgerStart(){return db?.items?.reduce((d,x)=>typeof x.d==='string'&&x.d<d?x.d:d,start)||start}
let statementPage=0,statementKey="";
const statementPageSize=8,importPageSize=10;
function render(){
month.min=ledgerStart().slice(0,7);if(month.value<month.min)month.value=month.min;let monthly=db.items.filter(x=>x.d.startsWith(month.value)),transactions=monthly.filter(x=>currencyOf(x)===viewCurrency),all=expenses(transactions),total=sum(all),limit=db.limits[budgetKey(month.value,viewCurrency)];
const totals=totalsFor(expenses(monthly));
const balances=wallets.map(w=>walletBalance(db.items,w,viewCurrency,db.opening?.[w+':'+viewCurrency]||0));
$('balanceLabel').textContent='Recorded balance · '+viewCurrency;showBalance(balances.reduce((a,b)=>a+b,0));
$('heroPeriod').textContent=monthNames[Number(month.value.slice(5))-1]+' '+month.value.slice(0,4);
const inc=sum(income(transactions));$('incomeTotal').textContent=money(inc);$('netTotal').textContent=money(inc-total);
$('heroLabel').textContent='Monthly spending · '+viewCurrency;
$('currencyPanel').innerHTML=codes.map(code=>'<button type="button" class="currency-card" data-currency="'+code+'" aria-pressed="'+(code===viewCurrency)+'"><small>'+code+'</small><strong>'+moneyFor(totals[code],code)+'</strong></button>').join('');
$('currencyPanel').querySelectorAll('button').forEach(b=>b.onclick=()=>{viewCurrency=b.dataset.currency;render()});
$('total').textContent=money(total);$('limits').textContent=limit?money(Math.abs(limit-total))+(total>limit?' over budget':' left of '+money(limit)):'No monthly budget set';
$('purchaseCount').textContent=String(all.length);$('averagePurchase').textContent=money(all.length?Math.round(total/all.length):0);
$('todayLabel').textContent='Today · '+displayDate(today());
const alert=$('budgetAlert');alert.hidden=!limit||total<limit*.8;alert.textContent=total>=limit?'Monthly spending limit reached.':'You have used '+Math.round(total/limit*100)+'% of your monthly budget.';const meter=$('budgetMeter');meter.hidden=!limit;meter.max=limit||1;meter.value=Math.min(total,limit||1);
renderMonthControl();
$('banks').replaceChildren();
wallets.forEach((w,i)=>{const value=sum(all.filter(x=>x.b===w)),card=el('button','','home-wallet');card.type='button';card.dataset.wallet=w;card.setAttribute('aria-label','Open '+w+' wallet details');const heading=el('div','','wallet-title');heading.append(el('span',w==='BOG'?'B':w==='TBC'?'T':'₾','wallet-mark'),el('strong',w==='Cash'?'Cash':w));card.append(heading,el('strong',money(balances[i]),'bank-value'),el('small',money(value)+' spent this month','wallet-monthly'));card.onclick=()=>{haptic();page('wallets');window.scrollTo({top:0,behavior:'smooth'})};$('banks').append(card)});
list.replaceChildren();const query=$('transactionSearch').value.trim();const source=query?db.items:transactions;const dayFilter=selectedDay?.startsWith(month.value)?selectedDay:'';
let rows=source.filter(x=>(query||!dayFilter||x.d===dayFilter)&&(filter.selectedIndex===0||filter.value===x.b||filter.value==='note'&&!x.n||filter.value===kindOf(x))&&matchesTransaction(x,query,cardName(x.card))).sort((a,b)=>b.d.localeCompare(a.d)||(Number(b.recordedAt||b.capturedAt||b.id)||0)-(Number(a.recordedAt||a.capturedAt||a.id)||0)||String(b.id).localeCompare(String(a.id)));
$('clearSearch').hidden=!query;
$('activityCount').textContent=query?rows.length+' search results · all dates & currencies':rows.length+' of '+transactions.length+' transactions'+(dayFilter?' · '+displayDate(dayFilter):'');
const key=JSON.stringify([month.value,viewCurrency,query,dayFilter,filter.value]);if(key!==statementKey){statementKey=key;statementPage=0}statementPage=Math.min(statementPage,Math.max(0,Math.ceil(rows.length/statementPageSize)-1));const firstRow=statementPage*statementPageSize,endRow=Math.min(firstRow+statementPageSize,rows.length);$('statementPager').hidden=rows.length<=statementPageSize;$('statementRange').textContent=(firstRow+1)+'–'+endRow+' of '+rows.length;$('statementPrev').disabled=statementPage===0;$('statementNext').disabled=endRow>=rows.length;
let group,lastDate;
for(let x of rows.slice(firstRow,endRow)){
 if(x.d!==lastDate){
  lastDate=x.d;group=document.createElement('div');group.className='dategroup';
  const heading=document.createElement('div');heading.className='dateheader';
  const date=document.createElement('span'),subtotal=document.createElement('span');
  date.textContent=displayDate(x.d);subtotal.textContent=query?'Search results':money(sum(expenses(rows.filter(r=>r.d===x.d))))+' spent';
  heading.append(date,subtotal);group.append(heading);list.append(group);
 }
 let btn=document.createElement('button');btn.className='entry';btn.innerHTML='<em></em><span></span><div class="amount"></div>';btn.firstChild.textContent=x.b;btn.firstChild.style.background=x.b==='BOG'?'#ffeadb':x.b==='Cash'?'#e1f1dc':'#dff5ff';let span=btn.children[1];span.textContent=x.s;const detail=[kindOf(x)==='transfer'?'Transfer to '+x.to:kindOf(x)==='income'?'Income':x.c,x.n||'Add note',...(cardName(x.card)?[cardName(x.card)]:[]),...(x.receipt?['Receipt attached']:[]),...(x.source?.startsWith('android-')?['Android payment alert · unverified']:[])].filter(Boolean).join(' · ');let sub=document.createElement('small');sub.textContent=detail;sub.title=detail;span.append(sub);btn.lastChild.textContent=(kindOf(x)==='income'?'+':kindOf(x)==='transfer'?'↔ ':'−')+moneyFor(x.a,currencyOf(x));if(kindOf(x)==='income')btn.lastChild.classList.add('income-amount');btn.onclick=()=>edit(x);addSwipe(btn,x);group.append(btn)
}
if(!rows.length)list.innerHTML='<div id=empty><h2>'+(query||transactions.length?'No matching transactions':'No transactions yet')+'</h2><small>'+(query||transactions.length?'Try another filter or search.':'Set up Apple Pay or add a transaction above.')+'</small></div>';
const breakdown=categoryNames().map(c=>[c,sum(all.filter(x=>x.c===c))]).filter(([,v])=>v).sort((a,b)=>b[1]-a[1]);
$('categories').hidden=!breakdown.length;
const split=$('split');split.replaceChildren();for(const [c,v] of breakdown){const row=el('div','','categoryline'),title=el('div','','category-label'),progress=el('progress','');title.append(el('span',c),el('span',money(v)));progress.max=total||1;progress.value=v;progress.setAttribute('aria-label',c+' share of spending');row.append(title,progress);split.append(row)}renderExtras();renderIntelligence();renderV5();}

function budget(){
 $('budgetLabel').textContent='Limit in '+viewCurrency;
 $('budgetAmount').value=(db.limits[budgetKey(month.value,viewCurrency)]||0)/100;
 $('budgetError').textContent='';budgetDialog.showModal();
}
$('budgetClose').onclick=()=>budgetDialog.close();
$('budgetForm').onsubmit=async e=>{e.preventDefault();const v=$('budgetAmount').value.trim();if(!cents(v)&&v!=='0'&&v!=='0.00')return $('budgetError').textContent='Enter a valid positive amount, or 0.';
 db.limits[budgetKey(month.value,viewCurrency)]=cents(v);if(!await persist())return;budgetDialog.close();render()};

function edit(x={},msg='',demo=false){if(main.dataset.private==='true')return;reviewId=undefined;receiptGeneration++;receiptBusy=false;receiptDraft=validReceipt(x.receipt)?x.receipt:'';$('attachFile').value='';$('attachStatus').textContent='Stored privately with the transaction as a compressed preview.';$('receiptAttach').hidden=demo;showReceipt();refreshCategories();$('transactionKind').value=kindOf(x);$('destination').value=x.to||'TBC';updateKind();active=x.id;manual=!!active;test=demo;updateKind();warn.textContent=msg;memo.value=x.n||'';shop.value=x.s||'';amt.value=x.a?(x.a/100).toFixed(2):'';day.setCustomValidity('');day.value=displayDate(x.d||(today().startsWith(month.value)?today():month.value===month.min?ledgerStart():month.value+'-01'));bank.value=x.b||'BOG';refreshCardChoices(x.card||'');currency.value=x.id||x.cur?currencyOf(x):viewCurrency;cat.value=x.c||suggest(shop.value,'');remove.hidden=!active;payment.querySelector('.primary').textContent=test?'Finish test':'Save transaction';editor.showModal()}
cat.onchange=()=>manual=true;memo.oninput=shop.oninput=()=>{if(!manual)cat.value=suggest(shop.value,memo.value)};
remove.onclick=async()=>{if(confirm('Move this transaction to Recently deleted?')){const x=db.items.find(x=>x.id===active);if(!x)return;db.trash=[{item:x,deletedAt:Date.now()},...(db.trash||[]).filter(y=>y.item.id!==active)].slice(0,20);db.items=db.items.filter(x=>x.id!==active);if(!await persist())return;editor.close();render()}};
payment.onsubmit=async e=>{e.preventDefault();if(test)return editor.close();if(receiptBusy)return warn.textContent='Please wait for the receipt to finish processing.';let a=cents(amt.value),date=parseDisplayDate(day.value);if(!a||!date||date<ledgerStart()){warn.textContent='Enter a positive amount and a valid date on or after '+displayDate(ledgerStart())+'.';if(!date||date<ledgerStart()){day.setCustomValidity('Enter a valid date in DD/MM/YYYY format, on or after '+displayDate(ledgerStart())+'.');day.reportValidity()}return;}let kind=$('transactionKind').value,to=$('destination').value;if(kind==='transfer'&&to===bank.value){warn.textContent='Choose a different destination wallet.';return}let previous=db.items.find(y=>y.id===active)||(db.bankReview||[]).find(y=>y.id===reviewId);let x={...(previous?.source?{source:previous.source,capturedAt:previous.capturedAt}:{}),id:active||crypto.randomUUID(),recordedAt:previous?.recordedAt||(Number(previous?.id)||Date.now()),a,b:bank.value,cur:currency.value,s:shop.value.trim()||(kind==='income'?'Income':kind==='transfer'?'Wallet transfer':'Apple Pay'),n:memo.value.trim(),d:date,c:cat.value,kind,...(kind==='transfer'?{to}:{}),...($('cardChoice').value&&kind!=='transfer'?{card:$('cardChoice').value}:{}),...(receiptDraft?{receipt:receiptDraft}:{})};const nextItems=[x,...db.items.filter(y=>y.id!==active)];if(new TextEncoder().encode(JSON.stringify({...db,items:nextItems})).length>1350000){warn.textContent='Ledger storage limit reached. Remove a receipt or export your data before adding more.';return}db.items=nextItems;if(reviewId){db.bankReview=(db.bankReview||[]).filter(y=>y.id!==reviewId);rememberBankAlert(reviewId)}if(!await persist())return;month.value=x.d.slice(0,7);viewCurrency=currencyOf(x);selectedDay='';$('transactionSearch').value='';filter.selectedIndex=0;editor.close();render()};
function tap(raw,demo=false){
let [b,v,...parts]=raw.split('/');if(!['BOG','TBC'].includes(b))return;
let s,a,cur;try{s=decodeURIComponent(parts.join('/')).trim().slice(0,100);({a,cur}=walletValue(decodeURIComponent(v||'')))}catch{return alert('Check the Shortcut URL encoding.')}
let d=today(),x={s,a,b,d,cur,n:'',c:suggest(s,'')};
if(demo)return edit(x,'Sample only · This purchase will not be saved.',true);
if(!a)return edit(x,'Enter the amount and check the currency, then save your purchase.');
if(db.items.some(y=>kindOf(y)==='expense'&&y.b===b&&y.s===(s||'Apple Pay')&&y.a===a&&currencyOf(y)===cur&&y.d===d&&Date.now()-(y.capturedAt||Number(y.id))<120000))return edit(x,'Possible duplicate. Close to skip or save as a separate purchase.');
edit(x,'Check the amount and currency for '+$('account').textContent+'. Save with or without a note.')}
function route(){let raw=location.hash.slice(1);if(raw){history.replaceState(null,'',location.pathname);tap(raw)}}
let chosenBank='BOG'
function chooseBank(b){
 chosenBank=b
 const link=location.origin+location.pathname+'#'+b+'/'
 $('prefix').textContent=$('previewPrefix').textContent=link
 $('copied').textContent=''
 $('promptStatus').textContent=''
 $('aiPrompt').textContent='Create a shortcut that accepts an Apple Pay transaction as input, extracts its amount and opens the URL https://pay-ledger-rosy.vercel.app/#'+b+'/ followed by the transaction amount.'
 $('copyPrompt').textContent='Copy '+b+' prompt'
 $('copyLink').textContent='Copy '+b+' link'
 document.querySelectorAll('.chosen').forEach(el=>el.textContent=b)
 for(const name of ['BOG','TBC']){
  const btn=$('choose'+name)
  btn.classList.toggle('primary',name===b)
  btn.setAttribute('aria-pressed',String(name===b))
  btn.onclick=()=>chooseBank(name)
 }
}
chooseBank('BOG')
$('copyPrompt').onclick=async()=>{const value=$('aiPrompt').textContent;try{await navigator.clipboard.writeText(value);$('promptStatus').textContent='Copied. Paste into Describe a shortcut.'}catch{prompt('Copy this prompt',value)}}
$('copyLink').onclick=async()=>{
 const link=$('prefix').textContent
 try{await navigator.clipboard.writeText(link);$('copied').textContent='Copied. Open Shortcuts.'}
 catch{prompt('Copy this link',link)}
}
$('openSetup').onclick=()=>guide.showModal()
if(location.hash==='#setup'){
 history.replaceState(null,'',location.pathname+location.search)
 guide.showModal()
}
function download(data,type,filename){let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([data],{type}));link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000)}
function backup(){download(csvReport(db.items.map(x=>({...x,cardName:cardName(x.card)})),displayDate),'text/csv;charset=utf-8','PayLedger.csv')}

let pickerYear=Number(month.value.slice(0,4));
const monthDialog=$('monthDialog');
function renderMonthChoices(){
 $('pickerYear').textContent=String(pickerYear);$('prevYear').disabled=pickerYear<=Number(month.min.slice(0,4));$('nextYear').disabled=pickerYear>=9999;
 const target=$('monthChoices');target.replaceChildren();
 for(let i=0;i<12;i++){
  const v=String(pickerYear).padStart(4,'0')+'-'+String(i+1).padStart(2,'0'),b=document.createElement('button');
  b.type='button';b.textContent=monthNames[i].slice(0,3);b.setAttribute('aria-label',monthNames[i]+' '+pickerYear);b.setAttribute('aria-pressed',String(v===month.value));b.disabled=v<month.min;
  b.onclick=()=>{if(b.disabled)return;month.value=v;monthDialog.close();render()};target.append(b);
 }
}
$('monthPicker').onclick=()=>{pickerYear=Number(month.value.slice(0,4));renderMonthChoices();monthDialog.showModal()};
$('monthClose').onclick=()=>monthDialog.close();
$('prevYear').onclick=()=>{if(pickerYear>Number(month.min.slice(0,4))){pickerYear--;renderMonthChoices()}};
$('nextYear').onclick=()=>{if(pickerYear<9999){pickerYear++;renderMonthChoices()}};
$('monthToday').onclick=()=>{month.value=today().slice(0,7);monthDialog.close();render()};
$('statementPrev').onclick=()=>{if(statementPage>0){statementPage--;render()}};$('statementNext').onclick=()=>{if(!$('statementNext').disabled){statementPage++;render()}};filter.onchange=render; $('transactionSearch').oninput=render;$('clearSearch').onclick=()=>{$('transactionSearch').value='';render()};$('quickAdd').onclick=()=>{haptic();edit()};
$('prevMonth').onclick=()=>{if(month.value>month.min){month.value=shiftMonth(month.value,-1);render()}};
$('nextMonth').onclick=()=>{if(month.value<'9999-12'){month.value=shiftMonth(month.value,1);render()}};
$('currentMonth').onclick=()=>{month.value=today().slice(0,7);render()};
async function init(){
 try{
 const state=await read();db=state.data;revision=state.revision;
 $('account').textContent=state.email;
 render();showOffline();main.hidden=false;loading.hidden=true;if(readDraft()){$('vaultStatus').textContent='An encrypted draft is available to recover.';page('profile')}route();if(window.PayLedgerNative)startAndroid()
 }catch{lock()}
}
window.onhashchange=()=>location.reload();
window.onpageshow=e=>{if(e.persisted)location.reload()};
document.addEventListener('visibilitychange',async()=>{
 if(document.hidden){document.body.style.visibility='hidden';return}
 try{
 if(revision&&!busy&&!unsynced&&navigator.onLine!==false&&(await read()).revision!==revision&&!busy){location.reload();return}
 }catch{lock()}
 document.body.style.visibility='visible'
});
$('action0').onclick=()=>{guide.showModal()}
$('action1').onclick=()=>{edit({kind:'income',cur:viewCurrency})}
$('action2').onclick=()=>{budget()}
$('action3').onclick=()=>{backup()}
$('action4').onclick=()=>{receiptGeneration++;receiptBusy=false;editor.close()}
$('action5').onclick=()=>{guide.close()}
$('action6').onclick=()=>{guide.close();tap(chosenBank+'/12.50/Test',true)}
function updateKind(){
 const k=$('transactionKind').value;refreshCardChoices($('cardChoice').value);$('destinationLabel').hidden=k!=='transfer';$('categoryLabel').hidden=k!=='expense';document.querySelector('.category-assist').hidden=k!=='expense'
 $('ai').hidden=!aiReady||k!=='expense'||test||!user
}
$('transactionKind').onchange=updateKind
function page(name){
 activePage=name;for(const p of ['home','wallets','assistant','analytics','profile']){$(p+'Page').hidden=p!==name}
 for(const b of document.querySelectorAll('[data-page]')){if(b.dataset.page===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{haptic();page(b.dataset.page);window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})})
$('walletAdd').onclick=()=>edit();$('allWallets').onclick=()=>{haptic();page('wallets');window.scrollTo({top:0,behavior:'smooth'})}
$('walletSetup').onclick=$('profileSetup').onclick=()=>guide.showModal()
function el(tag,content,className){const node=document.createElement(tag);node.textContent=content??'';if(className)node.className=className;return node}
function renderExtras(){
 const cards=$('walletCards');cards.replaceChildren();$('rateStatus').replaceChildren()
 for(const w of wallets){
  const card=el('article','','wallet-card');card.dataset.wallet=w;const head=el('div','','wallet-card-head');head.append(el('span',w==='BOG'?'B':w==='TBC'?'T':'₾','wallet-mark'),el('h3',w==='Cash'?'Cash wallet':w==='BOG'?'Bank of Georgia':'TBC Bank'));card.append(head,el('small','Recorded balances','wallet-balance-label'))
  const values=el('div','','wallet-values');for(const code of codes){const n=walletBalance(db.items,w,code,db.opening?.[w+':'+code]||0);const row=el('div','','wallet-value');row.append(el('small',code),el('strong',moneyFor(n,code)));values.append(row)}card.append(values)
  const reported=el('div','','bank-reported');
  for(const code of codes){const snap=db.bankAlerts?.[w+':'+code];if(snap&&Number.isSafeInteger(snap.cents)&&Number.isSafeInteger(snap.capturedAt)){const row=el('div','','bank-snapshot');row.append(el('strong',moneyFor(snap.cents,code)),el('small','SMS · '+new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tbilisi',dateStyle:'short',timeStyle:'short'}).format(new Date(snap.capturedAt))));reported.append(row)}}
  if(reported.childElementCount){card.append(el('p','Last reported bank balance (not live)','muted'),reported)}
  cards.append(card)
 }
 renderBankReview();
 $('analysisMonth').textContent=month.value.slice(5)+'/'+month.value.slice(0,4)+' · '+viewCurrency
 const trend=$('trend');trend.replaceChildren()
 const periods=Array.from({length:6},(_,i)=>shiftMonth(month.value,i-5)),stats=periods.map(p=>monthlySummary(db.items,p,viewCurrency)),max=Math.max(1,...stats.flatMap(x=>[x.income,x.expense]))
 stats.forEach((x,i)=>{
  const p=periods[i],row=el('button','','trend-column');row.type='button';row.disabled=p<month.min;row.setAttribute('aria-pressed',String(p===month.value));const label=monthNames[Number(p.slice(5))-1].slice(0,3);row.setAttribute('aria-label',label+' '+p.slice(0,4)+': income '+money(x.income)+', expenses '+money(x.expense));
  const pair=el('div','','trend-pair');for(const [type,v] of [['income',x.income],['expense',x.expense]]){const bar=el('div','','trend-bar '+type);bar.style.height=(v?Math.max(2,v/max*100):0)+'%';pair.append(bar)}row.append(pair,el('small',label));row.onclick=()=>{haptic();month.value=p;selectedDay='';render()};trend.append(row)
 })
 const latest=stats.at(-1);$('trendDetail').replaceChildren(el('div',monthNames[Number(month.value.slice(5))-1]+' '+month.value.slice(0,4),'trend-detail-month'));
 for(const [label,v] of [['Income',latest.income],['Expenses',latest.expense],['Net',latest.income-latest.expense]]){const metric=el('div','','trend-metric');metric.append(el('small',label),el('strong',money(v)));$('trendDetail').append(metric)}
 renderPlans();renderCards();renderCategoryList();renderSharePlans();renderVaultStatus()
}
function rememberBankAlert(id){db.bankHandled=[...new Set([...(db.bankHandled||[]),id])].slice(-2000)}
function renderBankReview(){
 const panel=$('bankReview'),list=$('bankReviewList'),rows=db.bankReview||[];panel.hidden=!rows.length;list.replaceChildren();
 for(const x of rows){
  const a=el('div','','bank-review-item'),head=el('div','','bank-review-head');
  head.append(el('strong',moneyFor(x.a,x.cur)),el('small',x.b+' · '+displayDate(x.d)));
  a.append(head,el('p',x.reason==='deposit'?'Deposit detected: income or transfer from your own wallet?':x.reason==='outgoing'?'Outgoing payment: expense or transfer to your own wallet?':'Possible SMS / notification duplicate: '+x.s,'muted'));
  const actions=el('div','','bank-review-actions');
  function action(label,kind){const b=el('button',label);b.type='button';b.onclick=()=>{
   const incoming=x.reason==='deposit'&&kind==='transfer';
   edit({...x,kind,b:incoming?'Cash':x.b,to:incoming?x.b:x.b==='BOG'?'TBC':'BOG'},kind==='transfer'?'Choose the source and destination wallets before saving.':'Confirm this transaction before saving.');
   reviewId=x.id;remove.hidden=true;
  };actions.append(b)}
  if(x.reason==='deposit'){action('Record income','income');action('Record transfer','transfer')}
  else if(x.reason==='outgoing'){action('Record expense','expense');action('Record transfer','transfer')}
  else action('Record separate expense','expense');
  const dismiss=el('button','Dismiss');dismiss.type='button';dismiss.onclick=async()=>{if(!confirm('Dismiss this alert without adding a transaction?'))return;rememberBankAlert(x.id);db.bankReview=db.bankReview.filter(y=>y.id!==x.id);if(await persist())render()};actions.append(dismiss);a.append(actions);list.append(a);
 }
}
$('openingWallet').onchange=$('openingCurrency').onchange=()=>{$('openingAmount').value=((db.opening?.[$('openingWallet').value+':'+$('openingCurrency').value]||0)/100).toFixed(2)}
$('openingForm').onsubmit=async e=>{e.preventDefault();const raw=$('openingAmount').value.trim().replace(',','.');if(!/^-?\d{1,8}(\.\d{1,2})?$/.test(raw))return alert('Enter a valid balance.');db.opening??={};db.opening[$('openingWallet').value+':'+$('openingCurrency').value]=Math.round(Number(raw)*100);if(await persist())render()}
let editingPlan
function updatePlanType(){const t=$('planType').value;$('planPeopleLabel').hidden=t!=='split';$('planDirectionLabel').hidden=t!=='debt';$('planWalletLabel').hidden=t!=='recurring';$('planPaid').parentElement.hidden=t==='recurring'||t==='split'}
$('planType').onchange=updatePlanType
$('planDue').oninput=()=>{$('planDue').value=formatDateInput($('planDue').value)}
function editPlan(x){
 editingPlan=x?.id;$('planType').value=x?.type||'goal';$('planName').value=x?.name||'';$('planAmount').value=x?(x.amount/100).toFixed(2):'';$('planPaid').value=((x?.paid||0)/100).toFixed(2);$('planCurrency').value=x?.cur||viewCurrency;$('planDue').value=displayDate(x?.due);$('planPeople').value=x?.people||2;$('planDirection').value=x?.direction||'lent';$('planWallet').value=x?.wallet||'BOG';$('planRemove').hidden=!x;$('planError').textContent='';updatePlanType();$('planDialog').showModal()
}
$('planAdd').onclick=()=>editPlan()
$('planClose').onclick=()=>$('planDialog').close()
$('planRemove').onclick=async()=>{if(!confirm('Delete this plan?'))return;db.plans=(db.plans||[]).filter(x=>x.id!==editingPlan);if(await persist()){$('planDialog').close();render()}}
$('planForm').onsubmit=async e=>{
 e.preventDefault();try{
 const dueRaw=$('planDue').value, due=parseDisplayDate(dueRaw),paidRaw=$('planPaid').value.trim().replace(',','.')
 if(dueRaw&&!due)throw Error('Use DD/MM/YYYY.')
 const type=$('planType').value
 if(!['recurring','split'].includes(type)&&(!/^\d{1,8}(\.\d{1,2})?$/.test(paidRaw)))throw Error('Check the progress amount.')
 const x=newPlan(type,{name:$('planName').value,amount:cents($('planAmount').value),currency:$('planCurrency').value,due,paid:['recurring','split'].includes(type)?0:cents(paidRaw),people:Number($('planPeople').value),direction:$('planDirection').value,wallet:$('planWallet').value})
 if(editingPlan)x.id=editingPlan;db.plans=(db.plans||[]).filter(y=>y.id!==editingPlan);db.plans.push(x);if(await persist()){$('planDialog').close();render()}
 }catch(err){$('planError').textContent=err.message}
}
function renderPlans(){
 const target=$('plans');target.replaceChildren()
 const items=db.plans||[]
 if(!items.length)target.append(el('p','No goals or commitments yet.','muted'))
 const recurring=recurringCandidates(db.items);$('recurringSuggestions').textContent=recurring.length?'Possible subscriptions or repeat purchases: '+recurring.map(x=>x.name+' ('+moneyFor(x.amount,x.cur)+')').join(', ')+'. Review before making a recurring plan.':''
 for(const x of items){const row=el('div','','plan-row'),b=el('button',x.name);b.onclick=()=>editPlan(x);row.append(b)
 let detail=x.type==='split'?'Your share: '+moneyFor(Math.round(x.amount/x.people),x.cur)+' · '+x.people+' people':x.type==='recurring'?'Monthly · '+moneyFor(x.amount,x.cur)+' · '+x.wallet:(x.type==='debt'?(x.direction==='lent'?'Lent · ':'Borrowed · '):'Saved · ')+moneyFor(x.paid,x.cur)+' / '+moneyFor(x.amount,x.cur)
 if(x.due)detail+=' · Due '+displayDate(x.due)+(x.due<today()&&(x.type==='recurring'||x.paid<x.amount)?' (overdue)':'')
 row.append(el('small',detail))
 if(x.type==='goal'||x.type==='debt'){const meter=el('progress','');meter.max=x.amount;meter.value=x.paid;row.append(meter)}
 if(x.type==='recurring'){const record=el('button','Record payment');record.onclick=()=>edit({a:x.amount,b:x.wallet,cur:x.cur,s:x.name,c:'Bills'});row.append(record);if(x.due){const advance=el('button','Mark paid · next month');advance.onclick=async()=>{if(!confirm('Advance this due date by one month? This does not create a transaction.'))return;const next=shiftMonth(x.due.slice(0,7),1);if(next.length!==7)return;const last=calendarDays(next).days.at(-1);x.due=next+'-'+String(Math.min(Number(x.due.slice(-2)),Number(last.slice(-2)))).padStart(2,'0');await saveAndRender()};row.append(advance)}}
 target.append(row)}
}
async function ask(body){
 const {data:{session}}=await client.auth.getSession()
 if(!session||session.user.id!==user.id)throw Error('Sign in again.')
 const response=await fetch('/api/claude',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Claude is unavailable.');return data
}
document.querySelectorAll('[data-question]').forEach(b=>b.onclick=()=>{$('question').value=b.dataset.question})
$('chatForm').onsubmit=async e=>{
 e.preventDefault();if(!aiReady||!confirm('Send your question and aggregate monthly financial totals to Claude (Anthropic)?'))return
 $('askClaude').disabled=true;$('chatQuestion').hidden=false;$('chatQuestion').textContent=$('question').value;$('chatAnswer').textContent='Thinking…'
 try{const rows=db.items.filter(x=>x.d.startsWith(month.value));const summary={month:month.value,dailyAllowanceDate:today(),spendingForecast:spendingForecast(db.items,month.value,today(),viewCurrency,start),dailyAllowance:dailyAllowance(db,today(),viewCurrency,db.limits[budgetKey(today().slice(0,7),viewCurrency)]),currency:viewCurrency,currencies:Object.fromEntries(codes.map(c=>[c,{...monthlySummary(rows,month.value,c),budget:db.limits[budgetKey(month.value,c)]||null,categories:Object.fromEntries(categoryNames().map(cat=>[cat,sum(expenses(rows).filter(x=>x.c===cat&&currencyOf(x)===c))]))}]))};const result=await ask({mode:'chat',question:$('question').value,summary});$('chatAnswer').textContent=result.answer}catch(err){$('chatAnswer').textContent=err.message}finally{$('askClaude').disabled=false}
}
$('scanReceipt').onclick=async()=>{
 const file=$('receiptFile').files?.[0];if(!file)return $('receiptStatus').textContent='Choose a receipt image first.'
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))return $('receiptStatus').textContent='Use JPG, PNG or WebP.'
 if(!confirm('Send this receipt image to Claude (Anthropic)? Avoid receipts containing sensitive details.'))return
 $('scanReceipt').disabled=true;$('receiptStatus').textContent='Reading receipt…'
 try{
 const bitmap=await createImageBitmap(file);const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();const image=canvas.toDataURL('image/jpeg',.76).split(',')[1];if(image.length>1600000)throw Error('Image is too large.')
 const r=await ask({mode:'receipt',media:'image/jpeg',image});const d=parseDisplayDate(r.date||'');edit({s:r.merchant,a:r.amount?Math.round(r.amount*100):0,cur:r.currency||viewCurrency,d:d&&d>=start?d:today()},'Check all receipt details before saving.');$('receiptStatus').textContent='Review the transaction.';$('receiptFile').value=''
 }catch(err){$('receiptStatus').textContent=err.message}finally{$('scanReceipt').disabled=false}
}
$('getRates').onclick=async()=>{const target=$('rateStatus');target.textContent='Loading rates…';try{const r=await fetch('/api/rates');if(!r.ok)throw Error();const {rates,date,source}=await r.json();target.replaceChildren(el('small',source+' · '+(displayDate(date)||'Latest available')));let equivalent=0;const totals=totalsFor(expenses(db.items.filter(x=>x.d.startsWith(month.value))));for(const c of codes){equivalent+=totals[c]*rates[c];if(c!=='GEL')target.append(el('p','1 '+c+' = ₾'+rates[c].toFixed(4)))}target.append(el('strong','Monthly spending equivalent: '+moneyFor(Math.round(equivalent),'GEL')))}catch{target.textContent='Rates unavailable. Original currency amounts are unchanged.'}}
$('excelReport').onclick=()=>download(excelReport(db.items.map(x=>({...x,cardName:cardName(x.card)})),displayDate),'application/vnd.ms-excel','PayLedger.xml')
$('printReport').onclick=()=>{
 const old=$('printSheet');if(old)old.remove();const sheet=el('section','');sheet.id='printSheet';sheet.hidden=true;sheet.append(el('h1','Pay Ledger · Transaction report'),el('p','Generated '+displayDate(today())))
 const table=el('table',''),headers=el('tr','');for(const name of ['Date','Type','Wallet','Amount','Merchant','Card','Note'])headers.append(el('th',name));table.append(headers);for(const x of db.items){const row=el('tr','');for(const v of [displayDate(x.d),kindOf(x),x.b+(x.to?' → '+x.to:''),moneyFor(x.a,currencyOf(x)),x.s,cardName(x.card),x.n])row.append(el('td',v));table.append(row)}sheet.append(table);document.body.append(sheet);window.print();sheet.remove()
}
$('passkeyLogin').onclick=async()=>{login.inert=true;try{const {error}=await client.auth.signInWithPasskey();if(error)throw error;location.reload()}catch(err){notice.textContent='Passkey sign-in failed. Use your password or try again.'}finally{login.inert=false}}
$('passkeyRegister').onclick=async()=>{try{const {error}=await client.auth.registerPasskey();if(error)throw error;$('passkeyStatus').textContent='Passkey registered.'}catch{$('passkeyStatus').textContent='Unable to register a passkey. Check device and Supabase settings.'}}
async function syncPending(){if(!unsynced||busy||navigator.onLine===false)return;if(await persist())render()}
$('syncNow').onclick=()=>{if(unsynced)syncPending();else $('sync').textContent='No unsynced changes.'}
function showOffline(){const n=$('offlineNotice');n.hidden=!unsynced&&navigator.onLine!==false;n.textContent=unsynced?(vault?'Unsynced changes · encrypted local draft enabled.':'Unsynced changes · Keep this tab open until saved.'):'You are offline · You can record transactions in this open tab.'}
window.addEventListener('online',()=>{showOffline();syncPending()})
window.addEventListener('offline',()=>{if(db){showOffline();$('sync').textContent='Offline · keep this tab open.'}})
window.addEventListener('beforeunload',e=>{if(unsynced){e.preventDefault();e.returnValue=''}})
// Financial intelligence, local preferences and controlled sharing.
const saveAndRender=async()=>{if(await persist()){render();return true}return false}
function renderIntelligence(){
 const date=today(),limit=db.limits[budgetKey(date.slice(0,7),viewCurrency)],stats=dailyAllowance(db,date,viewCurrency,limit);
 $('allowanceValue').textContent=stats.hasBalance?money(stats.perDay)+' / day':'—';
 $('allowanceMessage').textContent=stats.hasBalance?'Estimate for '+stats.remainingDays+' remaining days, after recorded bills, reserve and budget. Not a bank balance.':'Set opening balances or record income first.';
 const metrics=$('allowanceBreakdown');metrics.replaceChildren();
 for(const [name,value] of [['Recorded funds',stats.balance],['Bills due',stats.upcoming],['Reserved',stats.reserve],['Unallocated',stats.available]]){const cell=el('div','');cell.append(el('small',name),el('strong',money(value)));metrics.append(cell)}
 const salary=nextSalary(date,Number(db.salaryDay||0));$('salaryCountdown').textContent=salary?(daysBetween(date,salary)===0?'Today':daysBetween(date,salary)+' days · '+displayDate(salary)):'Not set';
 const score=budgetScore(stats,limit);$('healthPanel').hidden=score===null;if(score!==null){$('healthScore').textContent=score+'/100';$('healthMeter').value=score}
 $('allowanceAI').disabled=!aiReady;
 renderCalendar();
}
function renderCalendar(){
 if(!selectedDay.startsWith(month.value))selectedDay='';
 const grid=$('calendarGrid');grid.replaceChildren();const cal=calendarDays(month.value);$('calendarPeriod').textContent=$('monthLabel').textContent+' · '+viewCurrency;
 for(let i=0;i<cal.offset;i++)grid.append(el('div','','calendar-blank'));
 const rows=db.items.filter(x=>currencyOf(x)===viewCurrency&&x.d.startsWith(month.value)),plans=(db.plans||[]).filter(x=>x.cur===viewCurrency&&x.type==='recurring'&&x.due);
 for(const date of cal.days){const b=el('button',String(Number(date.slice(-2))));b.type='button';b.disabled=date<ledgerStart();b.setAttribute('aria-pressed',String(date===selectedDay));if(date===today())b.classList.add('today');const daily=rows.filter(x=>x.d===date),spent=sum(expenses(daily)),earned=sum(income(daily)),due=plans.filter(x=>x.due===date);if(spent)b.append(el('small',money(spent)));else if(earned)b.append(el('small','+'+money(earned)));if(due.length)b.append(el('small','Bill due','due-mark'));b.setAttribute('aria-label',displayDate(date)+', spent '+money(spent)+', income '+money(earned)+(due.length?', '+due.length+' bills due':''));b.onclick=()=>{selectedDay=selectedDay===date?'':date;$('transactionSearch').value='';render()};grid.append(b)}
 $('clearCalendar').hidden=!selectedDay;$('calendarSelection').textContent=selectedDay?displayDate(selectedDay)+' selected · transactions filtered on Home.':'Tap a date to see its transactions and bills.';
 const out=$('calendarBills');out.replaceChildren();const bills=plans.filter(x=>selectedDay?x.due===selectedDay:x.due<=today());for(const x of bills.slice(0,12))out.append(el('p',x.name+' · '+moneyFor(x.amount,x.cur)+' · '+displayDate(x.due)+(x.due<today()?' · overdue':'')));
}
$('clearCalendar').onclick=()=>{selectedDay='';render()};
for(let i=1;i<=31;i++)$('salaryDay').add(new Option(String(i),String(i)));
function openAllowance(){ $('reserveLabel').textContent='Reserve ('+viewCurrency+')';$('reserveAmount').value=((db.reserves?.[viewCurrency]||0)/100).toFixed(2);$('salaryDay').value=String(db.salaryDay||0);$('intelligenceError').textContent='';$('intelligenceDialog').showModal()}
$('salarySettings').onclick=$('allowanceSettings').onclick=openAllowance;
$('intelligenceClose').onclick=()=>$('intelligenceDialog').close();
$('intelligenceForm').onsubmit=async e=>{e.preventDefault();const raw=$('reserveAmount').value.trim().replace(',','.');if(!/^\d{1,8}(\.\d{1,2})?$/.test(raw))return $('intelligenceError').textContent='Enter a nonnegative reserve.';db.reserves??={};db.reserves[viewCurrency]=Math.round(Number(raw)*100);db.salaryDay=Number($('salaryDay').value);if(await saveAndRender())$('intelligenceDialog').close()};
$('allowanceAI').onclick=()=>{const date=today();month.value=date.slice(0,7);render();page('assistant');$('question').value='Explain my daily spending allowance using the recorded balance, due bills, reserve and remaining budget. Point out any missing records.';window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
function renderCards(){const out=$('cardList');out.replaceChildren();for(const c of db.cards||[]){const row=el('div','','card-item'),content=el('div','');const total=sum(expenses(db.items.filter(x=>x.card===c.id&&x.d.startsWith(month.value)&&currencyOf(x)===viewCurrency)));content.append(el('strong',c.name),el('small',c.bank+' · '+money(total)+' this month'+(c.archived?' · archived':'')));const btn=el('button','Edit');btn.onclick=()=>openCard(c);row.append(content,btn);out.append(row)}if(!(db.cards||[]).length)out.append(el('p','No card nicknames yet.','muted'))}
function openCard(c){editingCard=c?.id||'';$('cardBank').value=c?.bank||'BOG';$('cardBank').disabled=!!c;$('cardName').value=c?.name||'';$('cardError').textContent='';$('cardArchive').hidden=!c;$('cardArchive').textContent=c?.archived?'Restore':'Archive';$('cardDialog').showModal()}
$('addCard').onclick=()=>openCard();$('cardClose').onclick=()=>$('cardDialog').close();
$('cardForm').onsubmit=async e=>{e.preventDefault();try{const name=cleanName($('cardName').value);if(!name)throw Error('Enter a card nickname.');if(name.replace(/\D/g,'').length>=12)throw Error('Use a nickname, never a full card number.');db.cards??=[];const other=db.cards.find(x=>x.id!==editingCard&&x.bank===$('cardBank').value&&x.name.toLowerCase()===name.toLowerCase());if(other)throw Error('That nickname already exists.');if(editingCard){const c=db.cards.find(x=>x.id===editingCard);c.name=name}else{if(db.cards.length>=30)throw Error('Maximum 30 card nicknames.');db.cards.push(createCard(name,$('cardBank').value))}if(await saveAndRender())$('cardDialog').close()}catch(err){$('cardError').textContent=err.message}};
$('cardArchive').onclick=async()=>{const c=db.cards.find(x=>x.id===editingCard);if(!c)return;c.archived=!c.archived;if(await saveAndRender())$('cardDialog').close()};
bank.onchange=()=>refreshCardChoices();
function renderCategoryList(){const out=$('categoryList');out.replaceChildren();for(const c of db.customCategories||[]){const row=el('div','','category-item');row.append(el('span',c));const b=el('button','Remove');b.onclick=async()=>{if(db.items.some(x=>x.c===c))return alert('This category is used by existing transactions. Change those transactions before removing it.');if(!confirm('Remove this category?'))return;db.customCategories=db.customCategories.filter(x=>x!==c);await saveAndRender()};row.append(b);out.append(row)}}
$('categoryForm').onsubmit=async e=>{e.preventDefault();const name=cleanName($('categoryName').value);if(!name||categoryNames().some(c=>c.toLowerCase()===name.toLowerCase()))return alert('Choose a unique category name.');db.customCategories??=[];if(db.customCategories.length>=24)return alert('Maximum 24 custom categories.');db.customCategories.push(name);if(await saveAndRender()){$('categoryName').value='';refreshCategories()}};
function validReceipt(data){return typeof data==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(data)&&data.length<=110000}
function showReceipt(){const img=$('receiptPreview'),valid=validReceipt(receiptDraft);img.hidden=!valid;$('removeReceipt').hidden=!valid;if(valid)img.src=receiptDraft;else img.removeAttribute('src')}
$('removeReceipt').onclick=()=>{receiptGeneration++;receiptBusy=false;receiptDraft='';$('attachFile').value='';showReceipt()};
$('attachFile').onchange=async()=>{const f=$('attachFile').files?.[0];if(!f)return;const token=++receiptGeneration;receiptBusy=true;$('attachStatus').textContent='Compressing…';try{if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>15000000)throw Error('Choose a JPG, PNG or WebP under 15 MB.');const bitmap=await createImageBitmap(f);const scale=Math.min(1,850/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();let data=canvas.toDataURL('image/jpeg',.65);if(data.length>110000)data=canvas.toDataURL('image/jpeg',.35);if(!validReceipt(data))throw Error('Receipt is too large. Try a cropped photo.');if(token!==receiptGeneration||!editor.open)return;receiptDraft=data;showReceipt();$('attachStatus').textContent='Receipt preview ready to save privately.'}catch(err){if(token===receiptGeneration)$('attachStatus').textContent=err.message}finally{if(token===receiptGeneration)receiptBusy=false}};
function renderSharePlans(){const select=$('sharePlan'),old=select.value;select.replaceChildren(new Option('Choose a split expense',''));for(const p of (db.plans||[]).filter(p=>p.type==='split'))select.add(new Option(p.name,p.id));if([...select.options].some(x=>x.value===old))select.value=old}
$('shareExpense').onclick=async()=>{try{const p=selectedShare((db.plans||[]).find(x=>x.id===$('sharePlan').value));const text='Pay Ledger · Shared expense\n'+p.name+'\nTotal: '+moneyFor(p.amount,p.cur)+'\nPeople: '+p.people+'\nApproximate equal share: '+moneyFor(p.share,p.cur);if(!confirm('Share only this expense name, amount, currency and split calculation? The recipient may keep a copy.'))return;if(navigator.share){await navigator.share({title:'Shared expense',text});$('shareStatus').textContent='Sharing completed.'}else{download(text,'text/plain;charset=utf-8','PayLedger-SharedExpense.txt');$('shareStatus').textContent='Summary downloaded. Share with your chosen recipient.'}}catch(err){$('shareStatus').textContent=err.name==='AbortError'?'Sharing cancelled.':err.message}};
function addSwipe(button,x){let x0=0,y0=0,ignore=false;button.addEventListener('touchstart',e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});button.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;if(!editor.open&&Math.abs(dx)>75&&Math.abs(dx)>Math.abs(dy)*1.8){ignore=true;edit(x);if(dx<0)warn.textContent='Review or use Delete to remove this transaction.';else if(kindOf(x)==='expense'){warn.textContent='Review or change the category before saving.';cat.focus()}haptic();setTimeout(()=>ignore=false,350)}},{passive:true});button.addEventListener('click',e=>{if(ignore){e.stopImmediatePropagation();e.preventDefault()}},true)}
function applyAppearance(){let palette='forest',emblem='gel';try{palette=localStorage.getItem('pay-ledger-palette')||palette;emblem=localStorage.getItem('pay-ledger-emblem')||emblem}catch{}if(!['forest','ocean','plum'].includes(palette))palette='forest';if(!['gel','letter','diamond'].includes(emblem))emblem='gel';document.documentElement.dataset.palette=palette;$('touchIcon').href='/icon-'+emblem+'.png';$('faviconIcon').href='/icon-'+emblem+'.png';$('palette').value=palette;$('emblem').value=emblem;for(const i of document.querySelectorAll('header strong i,.auth-brand i'))i.textContent=({gel:'₾',letter:'PL',diamond:'◆'})[emblem]}
for(const name of ['palette','emblem'])$(name).onchange=()=>{try{localStorage.setItem('pay-ledger-'+name,$(name).value)}catch{}applyAppearance()};applyAppearance();
// Only an authenticated owner can restore their own encrypted pending writes.
// The original revision is checked before restoring to avoid replacing a newer ledger.
function vaultStorageKey(){return user?.id?'pay-ledger-draft:'+user.id:''}
function readDraft(){try{const k=vaultStorageKey();return k?JSON.parse(localStorage.getItem(k)||'null'):null}catch{return null}}
function clearEncryptedDraft(){try{const k=vaultStorageKey();if(k)localStorage.removeItem(k)}catch{}}
async function storeEncryptedDraft(){if(!vault||!user)return;try{const existing=readDraft();if(existing&&existing.salt!==vault.salt)throw Error('Another encrypted draft exists.');const packet=await sealVault(vault,user.id,{revision,contents:db});localStorage.setItem(vaultStorageKey(),JSON.stringify(packet));$('vaultStatus').textContent='Encrypted pending changes stored on this device.'}catch{vault=null;$('vaultStatus').textContent='Unable to store encrypted draft. Keep this tab open.';alert('Encrypted storage failed. Keep this tab open until you sync.')}}
function renderVaultStatus(){if(!user)return;$('vaultStatus').textContent=readDraft()?'Encrypted pending draft available on this device.':vault?'Encryption enabled for this signed-in tab.':'Encryption not enabled.'}
$('vaultSettings').onclick=()=>{const past=readDraft();vaultMode=past?'recover':'enable';$('vaultDescription').textContent=past?'Enter the passphrase to recover pending records. Restoration is allowed only if the cloud ledger has not changed.':'Set a separate passphrase for encrypted offline changes. If you forget it, the draft cannot be recovered. Enable again each session.';$('vaultSubmit').textContent=past?'Recover draft':'Enable encryption';$('vaultDiscard').hidden=!past;$('vaultDownload').hidden=!past;$('vaultPass').value='';$('vaultError').textContent='';$('vaultDialog').showModal()};
$('vaultDownload').onclick=()=>{const packet=readDraft();if(packet)download(JSON.stringify(packet),'application/json','PayLedger-EncryptedDraft.json')};
$('vaultClose').onclick=()=>{$('vaultPass').value='';$('vaultDialog').close()};$('vaultDialog').addEventListener('close',()=>{$('vaultPass').value=''})
$('vaultDiscard').onclick=()=>{if(!confirm('Permanently delete this local encrypted draft? Cloud records are unchanged.'))return;clearEncryptedDraft();vault=null;$('vaultDialog').close();renderVaultStatus()};
$('vaultForm').onsubmit=async e=>{e.preventDefault();if(!user)return;const pass=$('vaultPass').value;$('vaultForm').inert=true;try{if(vaultMode==='recover'){const packet=readDraft();if(!packet)throw Error('Draft unavailable.');const r=await openVault(pass,user.id,packet);if(r.payload.revision!==revision)throw Error('Cloud ledger changed. Draft kept encrypted to avoid overwriting newer records.');if(!Array.isArray(r.payload.contents?.items)||!r.payload.contents?.limits)throw Error('Invalid draft.');vault=r.vault;db=r.payload.contents;unsynced=true;render();showOffline();$('vaultDialog').close();if(navigator.onLine!==false)await syncPending()}else{vault=await deriveVault(pass);if(unsynced)await storeEncryptedDraft();$('vaultDialog').close()}renderVaultStatus()}catch(err){$('vaultError').textContent=err.message||'Unable to decrypt this draft.'}finally{$('vaultPass').value='';$('vaultForm').inert=false}};
if(androidApp){$('androidLoginHelp').hidden=false;$('androidBrowser').onclick=async()=>{if(window.PayLedgerNative)await nativeRequest('openBrowser').catch(()=>{notice.textContent='Open pay-ledger-rosy.vercel.app manually in Chrome.'});else notice.textContent='Open pay-ledger-rosy.vercel.app manually in Chrome.'}}
// 5.0: device-local presentation preferences, private ledger intelligence and reviewed imports.
const salaryKeys=['dayHours','dayRate','nightHours','nightRate','overtimeHours','overtimeRate','bonus','targetHours'];
const salaryDefaults=Object.fromEntries(salaryKeys.map(k=>[k,k==='targetHours'?'160':'0']));
function salaryData(){return {...salaryDefaults,...(db.salaryEstimates?.[month.value]||{})}}
function metric(label,value){const n=el('div','');n.append(el('small',label),el('strong',value));return n}
function renderV5(){
 const date=today(),forecast=spendingForecast(db.items,month.value,date,viewCurrency,start);
 $('forecastValue').textContent=forecast?money(forecast.projected):'—';$('forecastText').textContent=forecast?'Estimated month-end spending from '+forecast.elapsed+' recorded tracking days; assumes the same daily pace. Not a guarantee.':'A current-month estimate needs at least seven tracking days and recorded spending.';
 const week=periodReport(db.items,date,viewCurrency),daily=periodReport(db.items,date,viewCurrency,1);
 $('weekSummary').replaceChildren(metric('Today spent',money(daily.spent)),metric('Last 7 days spent',money(week.spent)),metric('Last 7 days income',money(week.income)),metric('Last 7 days records',String(week.count)));
 $('outlookAI').disabled=!aiReady;
 let estimate;try{estimate=salaryEstimate(salaryData())}catch{estimate=salaryEstimate(salaryDefaults)}$('salaryPeriod').textContent=month.value;$('salaryGross').textContent=moneyFor(estimate.gross,'GEL');$('salaryDetail').replaceChildren(metric('Hours worked',String(estimate.hours)),metric('Hours remaining',String(estimate.remaining)));$('salaryProgress').max=estimate.target||1;$('salaryProgress').value=estimate.target?Math.min(estimate.hours,estimate.target):0;
 const alerts=[];const current=date.slice(0,7),limit=db.limits[budgetKey(current,viewCurrency)]||0,spent=sum(expenses(db.items.filter(x=>x.d.startsWith(current)&&x.d<=date&&currencyOf(x)===viewCurrency)));
 if(limit&&spent>=limit*.8)alerts.push({title:spent>=limit?'Budget reached':'Budget approaching',detail:money(spent)+' of '+money(limit),page:'home'});
 if(db.bankReview?.length)alerts.push({title:'Bank alerts need review',detail:db.bankReview.length+' pending',page:'wallets'});
 for(const p of db.plans||[])if(p.type==='recurring'&&p.due&&daysBetween(date,p.due)<=7)alerts.push({title:p.name,detail:moneyFor(p.amount,p.cur)+' · '+(p.due<date?'Overdue':displayDate(p.due)),page:'analytics'});
 const list=$('alertList');list.replaceChildren();$('alertCount').textContent=String(alerts.length);if(!alerts.length)list.append(el('p','No alerts right now.','muted'));for(const a of alerts){const b=el('button','','alert-item');b.type='button';b.append(el('strong',a.title),el('small',a.detail));b.onclick=()=>{$('alertsDialog').close();page(a.page);window.scrollTo({top:0})};list.append(b)}
 const trash=$('trashList');trash.replaceChildren();for(const entry of db.trash||[]){const x=entry.item;if(!x)continue;const row=el('div','','bank-review-item');row.append(el('strong',x.s+' · '+moneyFor(x.a,currencyOf(x))),el('small',displayDate(x.d)));const b=el('button','Restore');b.onclick=async()=>{if(db.items.some(y=>y.id===x.id))return alert('This transaction already exists.');db.items.unshift(x);db.trash=db.trash.filter(y=>y.item.id!==x.id);if(await persist())render()};row.append(b);trash.append(row)}if(!db.trash?.length)trash.append(el('p','No recently deleted transactions.','muted'));$('clearTrash').hidden=!db.trash?.length;
 applyWidgetLayout();
}
$('salaryEdit').onclick=()=>{const v=salaryData();for(const k of salaryKeys)$(k).value=v[k];$('salaryError').textContent='';$('salaryDialog').showModal()};
$('salaryClose').onclick=()=>$('salaryDialog').close();
$('salaryForm').onsubmit=async e=>{e.preventDefault();try{const raw=Object.fromEntries(salaryKeys.map(k=>[k,$(k).value.trim()]));salaryEstimate(raw);const next={...db,salaryEstimates:{...(db.salaryEstimates||{}),[month.value]:raw}};if(new TextEncoder().encode(JSON.stringify(next)).length>1350000)throw Error('Ledger storage limit reached.');db=next;if(await persist()){$('salaryDialog').close();render()}}catch(err){$('salaryError').textContent=err.message}};
$('clearTrash').onclick=async()=>{if(confirm('Permanently clear recently deleted records?')){db.trash=[];if(await persist())render()}};
$('alertsOpen').onclick=()=>$('alertsDialog').showModal();$('alertsClose').onclick=()=>$('alertsDialog').close();
$('themeChoice').onchange=()=>setTheme($('themeChoice').value);$('lockAccount').onclick=logout;
$('outlookAI').onclick=()=>{page('assistant');$('question').value='Explain my recorded spending pattern and suggest ways to stay within my budget. Explain limitations.';window.scrollTo({top:0})};
$('quickExpense').onclick=()=>edit();$('quickTransfer').onclick=()=>edit({kind:'transfer',b:'BOG',to:'TBC',cur:viewCurrency});$('quickScan').onclick=()=>{page('assistant');$('receiptFile').scrollIntoView({block:'center'})};
function privacy(value){main.dataset.private=String(value);$('privacyScreen').hidden=!value;$('privacyToggle').setAttribute('aria-pressed',String(value));$('privacyToggle').textContent=value?'Show details':'Hide details';if(value)document.querySelectorAll('dialog[open]').forEach(d=>d.close())}
$('privacyToggle').onclick=()=>privacy(main.dataset.private!=='true');$('privacyReveal').onclick=()=>privacy(false);
const widgets=[['wallets','.wallet-overview','Wallets'],['activity','.activity','Transactions'],['allowance','.intelligence-card','Allowance'],['outlook','#insightCard','Spending outlook'],['calendar','.calendar-card','Calendar'],['categories','.categories','Categories']];
let widgetPrefs={order:widgets.map(w=>w[0]),hidden:[]};
try{const p=JSON.parse(localStorage.getItem('pay-ledger-widgets')||'null');if(p&&Array.isArray(p.order)&&Array.isArray(p.hidden)){const order=[...new Set(p.order.filter(k=>widgets.some(w=>w[0]===k)))];widgetPrefs={order:[...order,...widgets.map(w=>w[0]).filter(k=>!order.includes(k))],hidden:p.hidden.filter(k=>widgets.some(w=>w[0]===k))}}}catch{}
function applyWidgetLayout(){const home=$('homePage');for(const key of widgetPrefs.order){const w=widgets.find(x=>x[0]===key),node=home.querySelector(w[1]);node.classList.toggle('widget-disabled',widgetPrefs.hidden.includes(key));home.append(node)}}
function saveWidgetPrefs(){try{localStorage.setItem('pay-ledger-widgets',JSON.stringify(widgetPrefs))}catch{}applyWidgetLayout();renderWidgetOptions()}
function renderWidgetOptions(){const list=$('widgetOptions');list.replaceChildren();widgetPrefs.order.forEach((key,i)=>{const w=widgets.find(x=>x[0]===key),row=el('div','','widget-option'),label=el('label',''),check=el('input','');check.type='checkbox';check.checked=!widgetPrefs.hidden.includes(key);check.onchange=()=>{widgetPrefs.hidden=widgetPrefs.hidden.filter(k=>k!==key);if(!check.checked)widgetPrefs.hidden.push(key);saveWidgetPrefs()};label.append(check,el('span',w[2]));row.append(label);for(const [text,delta] of [['↑',-1],['↓',1]]){const b=el('button',text);b.type='button';b.setAttribute('aria-label','Move '+w[2]+(delta<0?' up':' down'));b.disabled=i+delta<0||i+delta>=widgetPrefs.order.length;b.onclick=()=>{[widgetPrefs.order[i],widgetPrefs.order[i+delta]]=[widgetPrefs.order[i+delta],widgetPrefs.order[i]];saveWidgetPrefs()};row.append(b)}list.append(row)})}
$('customizeHome').onclick=()=>{renderWidgetOptions();$('widgetDialog').showModal()};$('widgetClose').onclick=()=>$('widgetDialog').close();$('widgetReset').onclick=()=>{widgetPrefs={order:widgets.map(w=>w[0]),hidden:[]};saveWidgetPrefs()};
let importDraft=[],pdfMode=false,importGeneration=0,importBusy=false,importPage=0;
function renderImportPage(){importPage=Math.max(0,Math.min(importPage,Math.ceil(importDraft.length/importPageSize)-1));const first=importPage*importPageSize,end=Math.min(first+importPageSize,importDraft.length);$('importRows').replaceChildren(...importDraft.slice(first,end).map(r=>r.node));$('importPager').hidden=importDraft.length<=importPageSize;$('importPrev').disabled=importPage===0;$('importNext').disabled=end>=importDraft.length;$('importRange').textContent=(first+1)+'–'+end+' of '+importDraft.length;}
$('importPrev').onclick=()=>{if(importPage>0){importPage--;renderImportPage()}};$('importNext').onclick=()=>{if(!$('importNext').disabled){importPage++;renderImportPage()}};
function setImportBusy(value){importBusy=value;$('importPreview').disabled=value;$('importWallet').disabled=value;$('importDialog').setAttribute('aria-busy',String(value));updateImportSelection()}
const bulkImportEligible=row=>Boolean(row.check&&!row.duplicate&&!row.possible);
function updateImportSelection(){const count=importDraft.filter(r=>r.check?.checked).length,eligible=importDraft.filter(bulkImportEligible);$('importSelectAll').disabled=importBusy||!eligible.length||eligible.every(r=>r.check.checked);$('importSelectionHint').textContent=eligible.length+' new rows available for bulk selection. Invalid rows and possible duplicates are skipped; review any warnings before saving.';$('importSelected').textContent=count+' selected';$('importClearSelection').disabled=!count;$('importSave').disabled=importBusy||!count;$('importSave').textContent=count?'Import '+count+' transaction'+(count===1?'':'s'):'Import selected rows'}
function clearImport(){importDraft=[];importPage=0;$('importPager').hidden=true;$('importRows').replaceChildren();$('importReview').hidden=true;$('importStatus').textContent='';updateImportSelection()}
function resetImport(){importGeneration++;pdfMode=false;setImportBusy(false);clearImport();for(const id of ['importText','importFile','pdfFile','excelFile','pdfText'])$(id).value='';$('pdfTextLabel').hidden=true;$('importAdvanced').open=false;$('importSource').textContent=''}
function startImportFile(id,manualReview){const g=++importGeneration;pdfMode=manualReview;clearImport();$('importSource').textContent='';$('importText').value='';$('pdfText').value='';$('pdfTextLabel').hidden=true;for(const other of ['importFile','pdfFile','excelFile'])if(other!==id)$(other).value='';setImportBusy(true);return g}
$('quickImport').onclick=()=>{resetImport();$('importDialog').showModal()};$('importClose').onclick=()=>$('importDialog').close();
$('importText').oninput=()=>{importGeneration++;setImportBusy(false);clearImport();$('importSource').textContent='Edited table · review the rows again.'};$('importWallet').onchange=clearImport;
$('importSelectAll').onclick=()=>{if(importBusy)return;for(const row of importDraft)if(row.check)row.check.checked=bulkImportEligible(row);updateImportSelection()};
$('importClearSelection').onclick=()=>{for(const row of importDraft)if(row.check)row.check.checked=false;updateImportSelection()};
$('downloadTemplate').onclick=()=>download('Date,Amount,Currency,Merchant,Type,Wallet,Destination\n','text/csv;charset=utf-8','PayLedger-import-template.csv');
$('importFile').onchange=async()=>{const file=$('importFile').files?.[0];if(!file)return;const g=startImportFile('importFile',false);try{if(file.size>200000)throw Error('Choose a file under 200 KB.');const result=await file.text();if(g!==importGeneration)return;$('importText').value=result;$('importSource').textContent='CSV ready. Review the transactions below.';setImportBusy(false);$('importPreview').click()}catch(e){if(g===importGeneration)$('importStatus').textContent=e.message}finally{if(g===importGeneration)setImportBusy(false)}};
$('excelFile').onchange=async()=>{const file=$('excelFile').files?.[0];if(!file)return;const g=startImportFile('excelFile',true);try{$('importStatus').textContent='Reading Excel workbook on this device…';if(file.size>5000000)throw Error('Choose a workbook under 5 MB.');const result=await workbookToCsv(new Uint8Array(await file.arrayBuffer()));if(g!==importGeneration)return;$('importText').value=result.csv;if(result.bank)$('importWallet').value=result.bank;$('importSource').textContent=result.bank?result.bank+' Excel · '+result.total+' posted movements · '+result.count+' reviewable · '+result.excluded+' internal/FX/savings excluded · '+result.issues.length+' unclear. Check each row before saving.': 'Excel · '+result.count+' rows. Check each row before saving.';setImportBusy(false);$('importPreview').click()}catch(e){if(g===importGeneration)$('importStatus').textContent=e.message}finally{if(g===importGeneration)setImportBusy(false)}};
$('importPreview').onclick=()=>{if(importBusy)return;clearImport();try{importDraft=statementRows($('importText').value,$('importWallet').value,importStart,today(),[...db.items,...(db.bankReview||[]),...(db.trash||[]).map(x=>x.item)],suggest);for(const row of importDraft){const box=el('div','','import-row');if(row.error){box.append(el('strong','Row '+row.line),el('small',row.error,'import-warning'));}else{const label=el('label',''),check=el('input','');check.type='checkbox';check.checked=!pdfMode&&!row.review&&!row.inferred&&!row.duplicate&&!row.possible;row.check=check;check.onchange=updateImportSelection;const content=el('div',''),line=el('div','','import-line');line.append(el('strong',row.x.s),el('span',(row.x.kind==='expense'?'−':row.x.kind==='income'?'+':'↔ ')+moneyFor(row.x.a,row.x.cur),'import-money'));content.append(line,el('small',displayDate(row.x.d)+' · '+row.x.b+' · '+row.x.kind));const warnings=[row.duplicate?'Exact match, review':row.possible?'Possible duplicate, review':'',row.inferred?'Inferred type, review':'',row.review].filter(Boolean);if(warnings.length)content.append(el('span',warnings.join(' · '),'import-warning'));label.append(check,content);box.append(label)}row.node=box}renderImportPage();$('importReview').hidden=false;updateImportSelection();$('importStatus').textContent=importDraft.length+' rows · '+importDraft.filter(r=>r.error).length+' invalid. Select only genuine new transactions.'}catch(e){$('importStatus').textContent=e.message}};
$('importSave').onclick=async()=>{if(importBusy||busy)return;const checked=importDraft.filter(r=>r.check?.checked),flagged=checked.filter(r=>r.review||r.inferred||r.duplicate||r.possible).length;if(!checked.length||!confirm('Import '+checked.length+' selected transactions into this account?'+(flagged?' '+flagged+' selected rows have review warnings. Confirm only if you have checked them.':'')))return;const selected=checked.map(r=>({...r.x,id:crypto.randomUUID(),recordedAt:Date.now()}));const next={...db,items:[...selected,...db.items]};if(new TextEncoder().encode(JSON.stringify(next)).length>1350000){$('importStatus').textContent='Ledger storage limit reached.';return}db=next;if(await persist()){statementPage=0;$('importDialog').close();clearImport();$('importText').value='';$('importFile').value='';render()}};
$('pdfFile').onchange=async()=>{const file=$('pdfFile').files?.[0];if(!file)return;const g=startImportFile('pdfFile',true);if(file.size>5000000){$('importStatus').textContent='Choose a PDF under 5 MB.';setImportBusy(false);return}
 let task;
 try{
  $('importStatus').textContent='Extracting PDF text on this device…';const path='/pdf.mjs',pdf=await import(path);pdf.GlobalWorkerOptions.workerSrc='/pdf.worker.mjs';
  task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true,useSystemFonts:false,stopAtErrors:true,useWasm:false,standardFontDataUrl:location.origin+'/pdf-standard_fonts/',cMapUrl:location.origin+'/pdf-cmaps/',cMapPacked:true});const doc=await task.promise;if(doc.numPages>30)throw Error('Choose a statement of up to 30 pages.');
  const lines=[],pdfPages=[];for(let p=1;p<=doc.numPages;p++){const page=await doc.getPage(p),content=await page.getTextContent();pdfPages.push(content.items);let line='',lastY=null;for(const item of content.items){if(typeof item.str!=='string')continue;const y=item.transform?.[5];if(lastY!==null&&Number.isFinite(y)&&Math.abs(y-lastY)>3&&line){lines.push(line.trim());line=''}line+=(line?' ':'')+item.str;lastY=y;if(item.hasEOL){lines.push(line.trim());line='';lastY=null}}if(line)lines.push(line.trim());page.cleanup();if(lines.join('\n').length>200000)throw Error('PDF text exceeds 200 KB. Split the statement.')}
  if(g!==importGeneration||!$('importDialog').open)return;const extracted=lines.join('\n');if(!extracted.trim())throw Error('No extractable text. Use CSV or transcribe the scanned statement.');$('pdfText').value=extracted;$('pdfTextLabel').hidden=false;const bog=bogStatementToCsv(pdfPages),tbc=bog.matched?null:tbcStatementToCsv(pdfPages),bankFormat=bog.matched?'BOG':tbc?.matched?'TBC':'',result=bog.matched?bog:tbc?.matched?tbc:pdfRowsToCsv(extracted);$('importText').value=result.csv;if(bankFormat){$('importWallet').value=bankFormat;$('importSource').textContent=bankFormat+' format: '+result.total+' posted movements, '+result.count+' reviewable rows, '+result.excluded+' own-account/savings/FX movements excluded and '+result.issues.length+' unclear rows. Check transfers, credits and adjustments before choosing rows. Skip own-account transfers and record them separately; opening balances are manual.';setImportBusy(false);$('importPreview').click();return} $('importSource').textContent=result.count?result.count+' possible rows found. Review only confirmed transactions; other rows may be missed.':'No clear signed rows found. Open the CSV or manual table section to reformat the extracted text.';if(result.count){setImportBusy(false);$('importPreview').click()}else $('importAdvanced').open=true;
 }catch(e){if(g===importGeneration)$('importStatus').textContent='PDF extraction unavailable or unsupported: '+e.message}finally{if(g===importGeneration)setImportBusy(false);if(task)await task.destroy().catch(()=>{})}
};
$('importDialog').addEventListener('close',resetImport);
startSession().catch(()=>{loading.hidden=false;loading.replaceChildren(document.createTextNode('Account service unavailable. Check your connection. '));const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';retry.onclick=()=>location.reload();loading.append(retry)})


let androidPolling=false,androidBound=false;
async function androidStatus(action='status'){
 if(!user||!androidBound)return;
 try{
 const r=await nativeRequest(action,user.id);
 $('androidStatus').textContent=r.enabled&&r.access?'Automatic capture is active. Supported alerts sync when Pay Ledger is open.':r.enabled?'Allow Pay Ledger in Android notification access settings.':'Automatic capture is off.';
 $('androidOff').disabled=!r.enabled;
 }catch{$('androidStatus').textContent='Android capture unavailable. Try reopening Pay Ledger.'}
}
async function startAndroid(){
 $('androidCapture').hidden=false;
 try{await nativeRequest('bind',user.id);androidBound=true}catch{$('androidStatus').textContent='Could not connect to Android capture.';return}
 $('androidOn').onclick=()=>androidStatus('enable');
 $('androidOff').onclick=()=>androidStatus('disable');
 await androidStatus();
 setInterval(()=>{if(!document.hidden){androidStatus();androidSync()}},12000);
 androidSync();
}
async function androidSync(){
 if(androidPolling||!androidBound||!user||!db||main.hidden||busy||unsynced||readDraft()||document.hidden||navigator.onLine===false||document.querySelector('dialog[open]'))return;
 androidPolling=true;const owner=user.id;
 try{
 const r=await nativeRequest('pull',owner);
 if(user.id!==owner||main.hidden||busy||unsynced||readDraft()||document.querySelector('dialog[open]')||navigator.onLine===false)return;
 const {next,ids,changed}=mergeAndroidEvents(db,r.events||[],start,suggest);
 if(changed){if(new TextEncoder().encode(JSON.stringify(next)).length>1350000)return;db=next;if(!await persist()||unsynced)return;render();}
 if(ids.length&&!unsynced&&user.id===owner)await nativeRequest('ack',owner,{ids});
 }catch{/* Keep pending alerts for retry. */}finally{androidPolling=false}
}
