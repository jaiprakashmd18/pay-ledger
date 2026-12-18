import {createClient} from '@supabase/supabase-js'
import {displayDate,parseDisplayDate,formatDateInput,shiftMonth} from './dates.js'
import {currencies,codes,currencyOf,moneyFor,budgetKey,totalsFor,walletValue} from './currencies.js'
import {wallets,kindOf,sum,expenses,income,walletBalance,monthlySummary,csvReport,excelReport,newPlan} from './finance.js'

const $=id=>document.getElementById(id);
const names=['month','editor','payment','memo','shop','amt','bank','day','cat','remove','warn','guide','filter','list'];
const [month,editor,payment,memo,shop,amt,bank,day,cat,remove,warn,guide,filter,list]=names.map($);
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tbilisi'}).format(new Date()),start='2026-12-18',money=n=>moneyFor(n,viewCurrency);
let viewCurrency='GEL';
let db,active,manual,test,revision,busy=false;
const main=document.querySelector('main'),loading=$('loading');
let client,user,aiReady=false,passkeysReady=false,unsynced=false,activePage='home'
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
 if(unsynced&&!confirm('Unsynced changes will be lost. Sign out anyway?'))return
 unsynced=false;main.hidden=true
 const {error}=await client.auth.signOut({scope:'local'})
 if(error){lock();return}
 location.replace('/')
}
async function persist(){
 if(navigator.onLine===false){unsynced=true;showOffline();$('sync').textContent='Offline · changes in this tab only. Keep it open.';return true}
 busy=true;main.inert=true;document.querySelectorAll('dialog').forEach(d=>d.inert=true);$('sync').textContent='Saving…'
 try{
 const next=crypto.randomUUID()
 const result=await client.from('ledgers').update({revision:next,contents:db}).eq('owner',user.id).eq('revision',revision).select('revision').single()
 if(result.error||result.data?.revision!==next)throw Error()
 revision=next;unsynced=false;showOffline();$('sync').textContent='Saved to your private account'
 return true
 }catch{lock();alert('Changes could not be confirmed. Reopen and check your ledger before retrying.');return false}
 finally{busy=false;main.inert=false;document.querySelectorAll('dialog').forEach(d=>d.inert=false)}
}
async function startSession(){
 const r=await fetch('/api/config',{cache:'no-store'})
 if(!r.ok)throw Error()
 const config=await r.json()
 client=createClient(config.url,config.key,{auth:{flowType:'pkce',detectSessionInUrl:false}})
 aiReady=config.ai;passkeysReady=config.passkeys===true; $('ai').hidden=!aiReady; $('askClaude').disabled=!aiReady;$('scanReceipt').disabled=!aiReady; $('claudeStatus').textContent=aiReady?'Claude is configured. Access may be restricted by the owner.':'Claude needs a server API key. Contact the owner.'; $('passkeyLogin').hidden=!passkeysReady||!window.PublicKeyCredential;$('passkeyRegister').hidden=!passkeysReady||!window.PublicKeyCredential; if(passkeysReady)$('passkeyStatus').textContent='Register a supported passkey on this device.'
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
function suggest(s,n){
const tokenize=x=>new Set(x.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]);
const a=tokenize(s+' '+n);let best=0,out='Other';
function score(t,c,w){let b=tokenize(t),v=w*[...b].filter(k=>a.has(k)).length/Math.sqrt(b.size||1);if(v>best){best=v;out=c}}
for(let c in seeds)score(seeds[c],c,1);
for(let x of db?.items||[])if(x.id!==active)score(x.s+' '+x.n,x.c,1.5);
return out}
function cents(v){v=v.trim().replace(',','.');return /^\d{1,8}(\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):0}
function render(){
let monthly=db.items.filter(x=>x.d.startsWith(month.value)),transactions=monthly.filter(x=>currencyOf(x)===viewCurrency),all=expenses(transactions),total=sum(all),limit=db.limits[budgetKey(month.value,viewCurrency)];
const totals=totalsFor(expenses(monthly));
const inc=sum(income(transactions));$('incomeTotal').textContent=money(inc);$('netTotal').textContent=money(inc-total);
$('heroLabel').textContent='Monthly spending · '+viewCurrency;
$('currencyPanel').innerHTML=codes.map(code=>'<button type="button" class="currency-card" data-currency="'+code+'" aria-pressed="'+(code===viewCurrency)+'"><small>'+code+'</small><strong>'+moneyFor(totals[code],code)+'</strong></button>').join('');
$('currencyPanel').querySelectorAll('button').forEach(b=>b.onclick=()=>{viewCurrency=b.dataset.currency;render()});
$('total').textContent=money(total);$('limits').textContent=limit?money(Math.abs(limit-total))+(total>limit?' over budget':' left of '+money(limit)):'No monthly budget set';
$('purchaseCount').textContent=String(all.length);$('averagePurchase').textContent=money(all.length?Math.round(total/all.length):0);
$('todayLabel').textContent='Today · '+displayDate(today());
const alert=$('budgetAlert');alert.hidden=!limit||total<limit*.8;alert.textContent=total>=limit?'Monthly spending limit reached.':'You have used '+Math.round(total/limit*100)+'% of your monthly budget.';const meter=$('budgetMeter');meter.hidden=!limit;meter.max=limit||1;meter.value=Math.min(total,limit||1);
renderMonthControl();
$('banks').innerHTML=wallets.map((b,i)=>{let value=sum(all.filter(x=>x.b===b)),color=['#df7c42','#078cb8','#629c7b'][i];return '<article style="--color:'+color+'"><div class="bank-name"><span class="dot"></span>'+(['BOG','TBC','Cash'][i])+'</div><div class="bank-value">'+money(value)+'</div><progress aria-label="'+b+' share of spending" max="'+(total||1)+'" value="'+value+'"></progress></article>'}).join('');
list.replaceChildren();let rows=transactions.filter(x=>filter.selectedIndex===0||filter.value===x.b||filter.value==='note'&&!x.n||filter.value===kindOf(x)).sort((a,b)=>b.d.localeCompare(a.d)||String(b.id).localeCompare(String(a.id)));
$('activityCount').textContent=rows.length+' of '+transactions.length+' transactions';
let group,lastDate;
for(let x of rows){
 if(x.d!==lastDate){
  lastDate=x.d;group=document.createElement('div');group.className='dategroup';
  const heading=document.createElement('div');heading.className='dateheader';
  const date=document.createElement('span'),subtotal=document.createElement('span');
  date.textContent=displayDate(x.d);subtotal.textContent=money(sum(expenses(rows.filter(r=>r.d===x.d))))+' spent';
  heading.append(date,subtotal);group.append(heading);list.append(group);
 }
 let btn=document.createElement('button');btn.className='entry';btn.innerHTML='<em></em><span></span><div class="amount"></div>';btn.firstChild.textContent=x.b;btn.firstChild.style.background=x.b==='BOG'?'#ffeadb':x.b==='Cash'?'#e1f1dc':'#dff5ff';let span=btn.children[1];span.textContent=x.s;for(let t of [kindOf(x)==='transfer'?'Transfer to '+x.to:kindOf(x)==='income'?'Income':x.c,x.n||'Add note']){let sub=document.createElement('small');sub.textContent=t;span.append(sub)}btn.lastChild.textContent=(kindOf(x)==='income'?'+':kindOf(x)==='transfer'?'↔ ':'')+money(x.a);if(kindOf(x)==='income')btn.lastChild.classList.add('income-amount');btn.onclick=()=>edit(x);group.append(btn)
}
if(!rows.length)list.innerHTML='<div id=empty><h2>'+(transactions.length?'No matching transactions':'No transactions yet')+'</h2><small>'+(transactions.length?'Try another filter.':'Set up Apple Pay or add a transaction above.')+'</small></div>';
const breakdown=Object.keys(seeds).map(c=>[c,sum(all.filter(x=>x.c===c))]).filter(([,v])=>v).sort((a,b)=>b[1]-a[1]);
$('categories').hidden=!breakdown.length;
$('split').innerHTML=breakdown.map(([c,v])=>'<div class="categoryline"><div class="category-label"><span>'+c+'</span><span>'+money(v)+'</span></div><progress aria-label="'+c+' share of spending" max="'+(total||1)+'" value="'+v+'"></progress></div>').join('');renderExtras()}

function budget(){
 $('budgetLabel').textContent='Limit in '+viewCurrency;
 $('budgetAmount').value=(db.limits[budgetKey(month.value,viewCurrency)]||0)/100;
 $('budgetError').textContent='';budgetDialog.showModal();
}
$('budgetClose').onclick=()=>budgetDialog.close();
$('budgetForm').onsubmit=async e=>{e.preventDefault();const v=$('budgetAmount').value.trim();if(!cents(v)&&v!=='0'&&v!=='0.00')return $('budgetError').textContent='Enter a valid positive amount, or 0.';
 db.limits[budgetKey(month.value,viewCurrency)]=cents(v);if(!await persist())return;budgetDialog.close();render()};

function edit(x={},msg='',demo=false){$('transactionKind').value=kindOf(x);$('destination').value=x.to||'TBC';updateKind();active=x.id;manual=!!active;test=demo;updateKind();warn.textContent=msg;memo.value=x.n||'';shop.value=x.s||'';amt.value=x.a?(x.a/100).toFixed(2):'';day.setCustomValidity('');day.value=displayDate(x.d||(today().startsWith(month.value)?today():month.value===month.min?start:month.value+'-01'));bank.value=x.b||'BOG';currency.value=x.id||x.cur?currencyOf(x):viewCurrency;cat.value=x.c||suggest(shop.value,'');remove.hidden=!active;payment.querySelector('.primary').textContent=test?'Finish test':'Save transaction';editor.showModal()}
cat.onchange=()=>manual=true;memo.oninput=shop.oninput=()=>{if(!manual)cat.value=suggest(shop.value,memo.value)};
remove.onclick=async()=>{if(confirm('Delete this transaction?')){db.items=db.items.filter(x=>x.id!==active);if(!await persist())return;editor.close();render()}};
payment.onsubmit=async e=>{e.preventDefault();if(test)return editor.close();let a=cents(amt.value),date=parseDisplayDate(day.value);if(!a||!date||date<start){warn.textContent='Enter a positive amount and a valid date on or after 18/12/2026.';if(!date||date<start){day.setCustomValidity('Enter a valid date in DD/MM/YYYY format, on or after 18/12/2026.');day.reportValidity()}return;}let kind=$('transactionKind').value,to=$('destination').value;if(kind==='transfer'&&to===bank.value){warn.textContent='Choose a different destination wallet.';return}let x={id:active||Date.now(),a,b:bank.value,cur:currency.value,s:shop.value.trim()||(kind==='income'?'Income':kind==='transfer'?'Wallet transfer':'Apple Pay'),n:memo.value.trim(),d:date,c:cat.value,kind,...(kind==='transfer'?{to}:{})};db.items=db.items.filter(y=>y.id!==active);db.items.unshift(x);if(!await persist())return;month.value=x.d.slice(0,7);viewCurrency=currencyOf(x);filter.selectedIndex=0;editor.close();render()};
function tap(raw,demo=false){
let [b,v,...parts]=raw.split('/');if(!['BOG','TBC'].includes(b))return;
let s,a,cur;try{s=decodeURIComponent(parts.join('/')).trim().slice(0,100);({a,cur}=walletValue(decodeURIComponent(v||'')))}catch{return alert('Check the Shortcut URL encoding.')}
let d=today(),x={s,a,b,d,cur,n:'',c:suggest(s,'')};
if(demo)return edit(x,'Sample only · This purchase will not be saved.',true);
if(!a)return edit(x,'Enter the amount and check the currency, then save your purchase.');
if(db.items.some(y=>kindOf(y)==='expense'&&y.b===b&&y.s===(s||'Apple Pay')&&y.a===a&&currencyOf(y)===cur&&y.d===d&&Date.now()-y.id<120000))return edit(x,'Possible duplicate. Close to skip or save as a separate purchase.');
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
function backup(){download(csvReport(db.items,displayDate),'text/csv;charset=utf-8','PayLedger.csv')}

let pickerYear=Number(month.value.slice(0,4));
const minYear=Number(start.slice(0,4)),monthDialog=$('monthDialog');
function renderMonthChoices(){
 $('pickerYear').textContent=String(pickerYear);$('prevYear').disabled=pickerYear<=minYear;$('nextYear').disabled=pickerYear>=9999;
 const target=$('monthChoices');target.replaceChildren();
 for(let i=0;i<12;i++){
  const v=String(pickerYear).padStart(4,'0')+'-'+String(i+1).padStart(2,'0'),b=document.createElement('button');
  b.type='button';b.textContent=monthNames[i].slice(0,3);b.setAttribute('aria-label',monthNames[i]+' '+pickerYear);b.setAttribute('aria-pressed',String(v===month.value));b.disabled=v<month.min;
  b.onclick=()=>{if(b.disabled)return;month.value=v;monthDialog.close();render()};target.append(b);
 }
}
$('monthPicker').onclick=()=>{pickerYear=Number(month.value.slice(0,4));renderMonthChoices();monthDialog.showModal()};
$('monthClose').onclick=()=>monthDialog.close();
$('prevYear').onclick=()=>{if(pickerYear>minYear){pickerYear--;renderMonthChoices()}};
$('nextYear').onclick=()=>{if(pickerYear<9999){pickerYear++;renderMonthChoices()}};
$('monthToday').onclick=()=>{month.value=today().slice(0,7);monthDialog.close();render()};
filter.onchange=render;
$('prevMonth').onclick=()=>{if(month.value>month.min){month.value=shiftMonth(month.value,-1);render()}};
$('nextMonth').onclick=()=>{if(month.value<'9999-12'){month.value=shiftMonth(month.value,1);render()}};
$('currentMonth').onclick=()=>{month.value=today().slice(0,7);render()};
async function init(){
 try{
 const state=await read();db=state.data;revision=state.revision;
 $('account').textContent=state.email;
 render();showOffline();main.hidden=false;loading.hidden=true;route()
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
$('action1').onclick=()=>{edit()}
$('action2').onclick=()=>{budget()}
$('action3').onclick=()=>{backup()}
$('action4').onclick=()=>{editor.close()}
$('action5').onclick=()=>{guide.close()}
$('action6').onclick=()=>{guide.close();tap(chosenBank+'/12.50/Test',true)}
function updateKind(){
 const k=$('transactionKind').value;$('destinationLabel').hidden=k!=='transfer';$('categoryLabel').hidden=k!=='expense';document.querySelector('.category-assist').hidden=k!=='expense'
 $('ai').hidden=!aiReady||k!=='expense'||test||!user
}
$('transactionKind').onchange=updateKind
function page(name){
 activePage=name;for(const p of ['home','wallets','assistant','analytics','profile']){$(p+'Page').hidden=p!==name}
 for(const b of document.querySelectorAll('[data-page]')){if(b.dataset.page===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>page(b.dataset.page))
$('walletAdd').onclick=()=>edit()
$('walletSetup').onclick=$('profileSetup').onclick=()=>guide.showModal()
function el(tag,content,className){const node=document.createElement(tag);node.textContent=content??'';if(className)node.className=className;return node}
function renderExtras(){
 const cards=$('walletCards');cards.replaceChildren();$('rateStatus').replaceChildren()
 for(const w of wallets){
  const card=el('article','','wallet-card');card.append(el('h3',w==='Cash'?'Cash wallet':w==='BOG'?'Bank of Georgia':'TBC Bank'))
  const values=el('div','','wallet-values');for(const code of codes){const n=walletBalance(db.items,w,code,db.opening?.[w+':'+code]||0);const row=el('div','','wallet-value');row.append(el('small',code),el('strong',moneyFor(n,code)));values.append(row)}card.append(values)
  cards.append(card)
 }
 $('analysisMonth').textContent=month.value.slice(5)+'/'+month.value.slice(0,4)+' · '+viewCurrency
 const trend=$('trend');trend.replaceChildren()
 const periods=Array.from({length:6},(_,i)=>shiftMonth(month.value,i-5)),stats=periods.map(p=>monthlySummary(db.items,p,viewCurrency)),max=Math.max(1,...stats.flatMap(x=>[x.income,x.expense]))
 stats.forEach((x,i)=>{const row=el('div','','trend-row'),head=el('div','','trend-head');head.append(el('strong',periods[i].slice(5)+'/'+periods[i].slice(0,4)),el('span','In '+money(x.income)+' · Out '+money(x.expense)));row.append(head);for(const [label,v,color] of [['Income',x.income,'#479a76'],['Expenses',x.expense,'#c88b64']]){const bar=el('progress','');bar.max=max;bar.value=v;bar.style.setProperty('--color',color);bar.setAttribute('aria-label',label);row.append(bar)}trend.append(row)})
 renderPlans()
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
 const candidates=new Map();for(const x of expenses(db.items)){if(!x.s||x.s==='Apple Pay'||x.c!=='Bills')continue;const k=x.s.toLowerCase()+':'+currencyOf(x)+':'+x.a;const entry=candidates.get(k)||{name:x.s,months:new Set(),cur:currencyOf(x),amount:x.a};entry.months.add(x.d.slice(0,7));candidates.set(k,entry)}const recurring=[...candidates.values()].filter(x=>x.months.size>=2).slice(0,5);$('recurringSuggestions').textContent=recurring.length?'Possible repeated bills: '+recurring.map(x=>x.name+' ('+moneyFor(x.amount,x.cur)+')').join(', ')+'. Review and add a recurring plan if appropriate.':''
 for(const x of items){const row=el('div','','plan-row'),b=el('button',x.name);b.onclick=()=>editPlan(x);row.append(b)
 let detail=x.type==='split'?'Your share: '+moneyFor(Math.round(x.amount/x.people),x.cur)+' · '+x.people+' people':x.type==='recurring'?'Monthly · '+moneyFor(x.amount,x.cur)+' · '+x.wallet:(x.type==='debt'?(x.direction==='lent'?'Lent · ':'Borrowed · '):'Saved · ')+moneyFor(x.paid,x.cur)+' / '+moneyFor(x.amount,x.cur)
 if(x.due)detail+=' · Due '+displayDate(x.due)+(x.due<today()&&(x.type==='recurring'||x.paid<x.amount)?' (overdue)':'')
 row.append(el('small',detail))
 if(x.type==='goal'||x.type==='debt'){const meter=el('progress','');meter.max=x.amount;meter.value=x.paid;row.append(meter)}
 if(x.type==='recurring'){const record=el('button','Record payment');record.onclick=()=>edit({a:x.amount,b:x.wallet,cur:x.cur,s:x.name,c:'Bills'});row.append(record)}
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
 $('askClaude').disabled=true;$('chatAnswer').textContent='Thinking…'
 try{const rows=db.items.filter(x=>x.d.startsWith(month.value));const summary={month:month.value,currencies:Object.fromEntries(codes.map(c=>[c,{...monthlySummary(rows,month.value,c),budget:db.limits[budgetKey(month.value,c)]||null,categories:Object.fromEntries(Object.keys(seeds).map(cat=>[cat,sum(expenses(rows).filter(x=>x.c===cat&&currencyOf(x)===c))]))}]))};const result=await ask({mode:'chat',question:$('question').value,summary});$('chatAnswer').textContent=result.answer}catch(err){$('chatAnswer').textContent=err.message}finally{$('askClaude').disabled=false}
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
$('excelReport').onclick=()=>download(excelReport(db.items,displayDate),'application/vnd.ms-excel','PayLedger.xml')
$('printReport').onclick=()=>{
 const old=$('printSheet');if(old)old.remove();const sheet=el('section','');sheet.id='printSheet';sheet.hidden=true;sheet.append(el('h1','Pay Ledger · Transaction report'),el('p','Generated '+displayDate(today())))
 const table=el('table',''),headers=el('tr','');for(const name of ['Date','Type','Wallet','Amount','Merchant','Note'])headers.append(el('th',name));table.append(headers);for(const x of db.items){const row=el('tr','');for(const v of [displayDate(x.d),kindOf(x),x.b+(x.to?' → '+x.to:''),moneyFor(x.a,currencyOf(x)),x.s,x.n])row.append(el('td',v));table.append(row)}sheet.append(table);document.body.append(sheet);window.print();sheet.remove()
}
$('passkeyLogin').onclick=async()=>{login.inert=true;try{const {error}=await client.auth.signInWithPasskey();if(error)throw error;location.reload()}catch(err){notice.textContent='Passkey sign-in failed. Use your password or try again.'}finally{login.inert=false}}
$('passkeyRegister').onclick=async()=>{try{const {error}=await client.auth.registerPasskey();if(error)throw error;$('passkeyStatus').textContent='Passkey registered.'}catch{$('passkeyStatus').textContent='Unable to register a passkey. Check device and Supabase settings.'}}
async function syncPending(){if(!unsynced||busy||navigator.onLine===false)return;if(await persist())render()}
$('syncNow').onclick=()=>{if(unsynced)syncPending();else $('sync').textContent='No unsynced changes.'}
function showOffline(){const n=$('offlineNotice');n.hidden=!unsynced&&navigator.onLine!==false;n.textContent=unsynced?'Unsynced changes · Keep this tab open until saved.':'You are offline · You can record transactions in this open tab.'}
window.addEventListener('online',()=>{showOffline();syncPending()})
window.addEventListener('offline',()=>{if(db){showOffline();$('sync').textContent='Offline · keep this tab open.'}})
window.addEventListener('beforeunload',e=>{if(unsynced){e.preventDefault();e.returnValue=''}})
startSession().catch(()=>{loading.hidden=false;loading.textContent='Account service unavailable. Check your connection or contact the ledger owner.'})
