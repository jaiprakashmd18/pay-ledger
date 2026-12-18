import {createClient} from '@supabase/supabase-js'
import {displayDate,parseDisplayDate,formatDateInput,shiftMonth} from './dates.js'
import {currencies,codes,currencyOf,moneyFor,budgetKey,totalsFor,walletValue} from './currencies.js'

const $=id=>document.getElementById(id);
const names=['month','editor','payment','memo','shop','amt','bank','day','cat','remove','warn','guide','filter','list'];
const [month,editor,payment,memo,shop,amt,bank,day,cat,remove,warn,guide,filter,list]=names.map($);
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tbilisi'}).format(new Date()),start='2026-12-18',money=n=>moneyFor(n,viewCurrency);
let viewCurrency='GEL';
let db,active,manual,test,revision,busy=false;
const main=document.querySelector('main'),loading=$('loading');
let client,user
const login=$('login'),notice=$('notice')
const currency=$('currency'),budgetDialog=$('budgetDialog')
function setTheme(theme){
 document.documentElement.dataset.theme=theme;
 for(const b of document.querySelectorAll('.theme-toggle')){
  b.querySelector('.theme-icon').textContent=theme==='dark'?'☀':'☾';
  b.querySelector('.theme-label').textContent=theme==='dark'?'Light':'Dark';
  b.setAttribute('aria-label',theme==='dark'?'Switch to light theme':'Switch to dark theme');
 }
 try{localStorage.setItem('pay-ledger-theme',theme)}catch{}
}
let theme='light';
try{theme=localStorage.getItem('pay-ledger-theme')|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch{}
setTheme(theme==='dark'?'dark':'light');
document.querySelectorAll('.theme-toggle').forEach(b=>b.onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'));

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
 main.hidden=true
 const {error}=await client.auth.signOut({scope:'local'})
 if(error){lock();return}
 location.replace('/')
}
async function persist(){
 busy=true;main.inert=true;editor.inert=true;budgetDialog.inert=true;$('sync').textContent='Saving…'
 try{
 const next=crypto.randomUUID()
 const result=await client.from('ledgers').update({revision:next,contents:db}).eq('owner',user.id).eq('revision',revision).select('revision').single()
 if(result.error||result.data?.revision!==next)throw Error()
 revision=next;$('sync').textContent='Saved to your private account'
 return true
 }catch{lock();alert('Changes could not be confirmed. Reopen and check your ledger before retrying.');return false}
 finally{busy=false;main.inert=false;editor.inert=false;budgetDialog.inert=false}
}
async function startSession(){
 const r=await fetch('/api/config',{cache:'no-store'})
 if(!r.ok)throw Error()
 const config=await r.json()
 client=createClient(config.url,config.key,{auth:{flowType:'pkce',detectSessionInUrl:false}})
 $('ai').hidden=!config.ai
 client.auth.onAuthStateChange((event,session)=>{
  if(user&&session?.user.id!==user.id){main.hidden=true;location.replace('/')}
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
 if(!session){loading.hidden=true;login.hidden=false;return}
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
 const signup=e.submitter===$('join')
 const values={email:$('email').value.trim().toLowerCase(),password:$('password').value}
 if(signup&&values.password.length<8){notice.textContent='Use at least 8 characters for a new account.';return}
 login.inert=true;notice.textContent='Please wait…'
 try{
 const {data,error}=signup?await client.auth.signUp({...values,options:{emailRedirectTo:location.origin+'/'}}):await client.auth.signInWithPassword(values)
 if(error)throw error
 if(!data.session){notice.textContent='Check your email to confirm your account, then sign in.';return}
 login.hidden=true;location.reload()
 }catch(err){notice.textContent=err.code==='invalid_credentials'?'Email or password did not match. Check the email you registered with or use Forgot password?':err.message||'Sign-in failed.'}
 finally{login.inert=false;$('password').value=''}
}
$('logout').onclick=logout
$('ai').onclick=async()=>{
 const merchant=shop.value.trim()
 if(!merchant)return warn.textContent='Enter a merchant first.'
 if(!confirm('Send only this merchant name to Google Gemini for a category suggestion?'))return
 $('ai').disabled=true
 try{
 const {data:{session}}=await client.auth.getSession()
 const res=await fetch('/api/category',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({merchant})})
 if(!res.ok)throw Error()
 const {category}=await res.json()
 if(shop.value.trim()===merchant&&editor.open){cat.value=category;manual=true}
 }catch{warn.textContent='Gemini is unavailable. You can still choose a category.'}
 finally{$('ai').disabled=false}
}
month.min=start.slice(0,7);month.value=today().slice(0,7);
$('todayLabel').textContent='Today · '+displayDate(today());
day.oninput=()=>{day.value=formatDateInput(day.value);day.setCustomValidity('')};
const seeds={Groceries:'carrefour spar nikora goodwill fresco vegetables milk eggs bread groceries fruit meat',Dining:'wolt glovo restaurant cafe coffee pizza lunch burger dinner mcdonalds',Transport:'bolt taxi metro bus transport petrol fuel',Shopping:'zara clothing shoes temu mall',Health:'psp aversi pharmacy medicine',Bills:'magticom silknet internet rent utilities',Education:'seu tuition university books',Other:''};
for(let c in seeds)cat.add(new Option(c,c));
function suggest(s,n){
const tokenize=x=>new Set(x.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]);
const a=tokenize(s+' '+n);let best=0,out='Other';
function score(t,c,w){let b=tokenize(t),v=w*[...b].filter(k=>a.has(k)).length/Math.sqrt(b.size||1);if(v>best){best=v;out=c}}
for(let c in seeds)score(seeds[c],c,1);
for(let x of db?.items||[])if(x.id!==active)score(x.s+' '+x.n,x.c,1.5);
return out}
function cents(v){v=v.trim().replace(',','.');return /^\d{1,8}(\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):0}
function render(){
let monthly=db.items.filter(x=>x.d.startsWith(month.value)),all=monthly.filter(x=>currencyOf(x)===viewCurrency),sum=r=>r.reduce((a,x)=>a+x.a,0),total=sum(all),limit=db.limits[budgetKey(month.value,viewCurrency)];
const totals=totalsFor(monthly);
$('heroLabel').textContent='Monthly spending · '+viewCurrency;
$('currencyPanel').innerHTML=codes.map(code=>'<button type="button" class="currency-card" data-currency="'+code+'" aria-pressed="'+(code===viewCurrency)+'"><small>'+code+'</small><strong>'+moneyFor(totals[code],code)+'</strong></button>').join('');
$('currencyPanel').querySelectorAll('button').forEach(b=>b.onclick=()=>{viewCurrency=b.dataset.currency;render()});
$('total').textContent=money(total);$('limits').textContent=limit?money(Math.abs(limit-total))+(total>limit?' over budget':' left of '+money(limit)):'No monthly budget set';
$('purchaseCount').textContent=String(all.length);$('averagePurchase').textContent=money(all.length?Math.round(total/all.length):0);
$('todayLabel').textContent='Today · '+displayDate(today());
const meter=$('budgetMeter');meter.hidden=!limit;meter.max=limit||1;meter.value=Math.min(total,limit||1);
$('prevMonth').disabled=month.value<=month.min;$('currentMonth').hidden=month.value===today().slice(0,7);
$('banks').innerHTML=['BOG','TBC'].map((b,i)=>{let value=sum(all.filter(x=>x.b===b)),color=i?'#078cb8':'#e96e33';return '<article style="--color:'+color+'"><div class="bank-name"><span class="dot"></span>'+(i?'TBC Bank':'Bank of Georgia')+'</div><div class="bank-value">'+money(value)+'</div><progress aria-label="'+b+' share of spending" max="'+(total||1)+'" value="'+value+'"></progress></article>'}).join('');
list.replaceChildren();let rows=all.filter(x=>filter.selectedIndex===0||filter.value===x.b||filter.selectedIndex===3&&!x.n).sort((a,b)=>b.d.localeCompare(a.d)||b.id-a.id);
$('activityCount').textContent=rows.length+' of '+all.length+' purchases';
let group,lastDate;
for(let x of rows){
 if(x.d!==lastDate){
  lastDate=x.d;group=document.createElement('div');group.className='dategroup';
  const heading=document.createElement('div');heading.className='dateheader';
  const date=document.createElement('span'),subtotal=document.createElement('span');
  date.textContent=displayDate(x.d);subtotal.textContent=money(sum(rows.filter(r=>r.d===x.d)));
  heading.append(date,subtotal);group.append(heading);list.append(group);
 }
 let btn=document.createElement('button');btn.className='entry';btn.innerHTML='<em></em><span></span><div class="amount"></div>';btn.firstChild.textContent=x.b;btn.firstChild.style.background=x.b==='BOG'?'#ffeadb':'#dff5ff';let span=btn.children[1];span.textContent=x.s;for(let t of [x.c,x.n||'Add note']){let sub=document.createElement('small');sub.textContent=t;span.append(sub)}btn.lastChild.textContent=money(x.a);btn.onclick=()=>edit(x);group.append(btn)
}
if(!rows.length)list.innerHTML='<div id=empty><h2>'+(all.length?'No matching purchases':'No purchases yet')+'</h2><small>'+(all.length?'Try another filter.':'Set up Apple Pay or add a purchase above.')+'</small></div>';
const breakdown=Object.keys(seeds).map(c=>[c,sum(all.filter(x=>x.c===c))]).filter(([,v])=>v).sort((a,b)=>b[1]-a[1]);
$('categories').hidden=!breakdown.length;
$('split').innerHTML=breakdown.map(([c,v])=>'<div class="categoryline"><div class="category-label"><span>'+c+'</span><span>'+money(v)+'</span></div><progress aria-label="'+c+' share of spending" max="'+(total||1)+'" value="'+v+'"></progress></div>').join('')}

function budget(){
 $('budgetLabel').textContent='Limit in '+viewCurrency;
 $('budgetAmount').value=(db.limits[budgetKey(month.value,viewCurrency)]||0)/100;
 $('budgetError').textContent='';budgetDialog.showModal();
}
$('budgetClose').onclick=()=>budgetDialog.close();
$('budgetForm').onsubmit=async e=>{e.preventDefault();const v=$('budgetAmount').value.trim();if(!cents(v)&&v!=='0'&&v!=='0.00')return $('budgetError').textContent='Enter a valid positive amount, or 0.';
 db.limits[budgetKey(month.value,viewCurrency)]=cents(v);if(!await persist())return;budgetDialog.close();render()};

function edit(x={},msg='',demo=false){active=x.id;manual=!!active;test=demo;warn.textContent=msg;memo.value=x.n||'';shop.value=x.s||'';amt.value=x.a?(x.a/100).toFixed(2):'';day.setCustomValidity('');day.value=displayDate(x.d||(today().startsWith(month.value)?today():month.value===month.min?start:month.value+'-01'));bank.value=x.b||'BOG';currency.value=x.id||x.cur?currencyOf(x):viewCurrency;cat.value=x.c||suggest(shop.value,'');remove.hidden=!active;payment.querySelector('.primary').textContent=test?'Finish test':'Save purchase';editor.showModal();memo.focus()}
cat.onchange=()=>manual=true;memo.oninput=shop.oninput=()=>{if(!manual)cat.value=suggest(shop.value,memo.value)};
remove.onclick=async()=>{if(confirm('Delete this purchase?')){db.items=db.items.filter(x=>x.id!==active);if(!await persist())return;editor.close();render()}};
payment.onsubmit=async e=>{e.preventDefault();if(test)return editor.close();let a=cents(amt.value),date=parseDisplayDate(day.value);if(!a||!date||date<start){warn.textContent='Enter a positive amount and a valid date on or after 18/12/2026.';if(!date||date<start){day.setCustomValidity('Enter a valid date in DD/MM/YYYY format, on or after 18/12/2026.');day.reportValidity()}return;}let x={id:active||Date.now(),a,b:bank.value,cur:currency.value,s:shop.value.trim()||'Apple Pay',n:memo.value.trim(),d:date,c:cat.value};db.items=db.items.filter(y=>y.id!==active);db.items.unshift(x);if(!await persist())return;month.value=x.d.slice(0,7);viewCurrency=currencyOf(x);filter.selectedIndex=0;editor.close();render()};
function tap(raw,demo=false){
let [b,v,...parts]=raw.split('/');if(!['BOG','TBC'].includes(b))return;
let s,a,cur;try{s=decodeURIComponent(parts.join('/')).trim().slice(0,100);({a,cur}=walletValue(decodeURIComponent(v||'')))}catch{return alert('Check the Shortcut URL encoding.')}
let d=today(),x={s,a,b,d,cur,n:'',c:suggest(s,'')};
if(demo)return edit(x,'Sample only · This purchase will not be saved.',true);
if(!a)return edit(x,'Enter the amount and check the currency, then save your purchase.');
if(db.items.some(y=>y.b===b&&y.s===(s||'Apple Pay')&&y.a===a&&currencyOf(y)===cur&&y.d===d&&Date.now()-y.id<120000))return edit(x,'Possible duplicate. Close to skip or save as a separate purchase.');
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
function backup(){let quote=v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';let csv=['Date,Bank,Amount,Currency,Merchant,Category,Note',...db.items.map(x=>[displayDate(x.d),x.b,(x.a/100).toFixed(2),currencyOf(x),x.s,x.c,x.n].map(quote).join(','))].join('\r\n');let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));link.download='TapLedger.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000)}
month.onchange=()=>{if(!month.value||month.value<month.min)month.value=today().slice(0,7);render()};filter.onchange=render;
$('prevMonth').onclick=()=>{if(month.value>month.min){month.value=shiftMonth(month.value,-1);render()}};
$('nextMonth').onclick=()=>{if(month.value<'9999-12'){month.value=shiftMonth(month.value,1);render()}};
$('currentMonth').onclick=()=>{month.value=today().slice(0,7);render()};
async function init(){
 try{
 const state=await read();db=state.data;revision=state.revision;
 $('account').textContent=state.email;
 render();main.hidden=false;loading.hidden=true;route()
 }catch{lock()}
}
window.onhashchange=()=>location.reload();
window.onpageshow=e=>{if(e.persisted)location.reload()};
document.addEventListener('visibilitychange',async()=>{
 if(document.hidden){document.body.style.visibility='hidden';return}
 try{
 if(revision&&!busy&&(await read()).revision!==revision&&!busy){location.reload();return}
 }catch{lock()}
 document.body.style.visibility='visible'
});
$('action0').onclick=()=>{guide.showModal()}
$('action1').onclick=()=>{edit()}
$('action2').onclick=()=>{budget()}
$('action3').onclick=()=>{backup()}
$('action4').onclick=()=>{editor.close()}
$('action5').onclick=()=>{guide.close()}
$('action6').onclick=()=>{guide.close();tap(chosenBank+'/12.50/Test',true)}
startSession().catch(()=>{loading.hidden=false;loading.textContent='Account service unavailable. Check your connection or contact the ledger owner.'})
