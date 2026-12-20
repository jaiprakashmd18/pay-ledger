import {Window} from 'happy-dom'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import * as dates from './dates.js'
import * as currencies from './currencies.js'
import * as finance from './finance.js'
import * as intelligence from './intelligence.js'
import * as vault from './vault.js'
import * as upgrade from './upgrade.js'
const w=new Window({url:'https://pay-ledger-rosy.vercel.app/',settings:{disableJavaScriptEvaluation:true,disableJavaScriptFileLoading:true,disableCSSFileLoading:true}})
const d=w.document
d.write(readFileSync('public/index.html','utf8').replace('<script src="/app.js" defer></script>',''))
const src=readFileSync('app.js','utf8').replace(/^import .*\n/gm,'').split('startSession().catch')[0]
let browserOpened=false
const ctx={document:d,window:w,navigator:{userAgent:'Android PayLedgerAndroid/1.0.1'},location:w.location,history:w.history,localStorage:w.localStorage,matchMedia:w.matchMedia.bind(w),Option:class {constructor(label,value){const o=d.createElement('option');o.textContent=label;o.value=value;return o}},...dates,...currencies,...finance,...intelligence,...vault,...upgrade,assert,nativeRequest:async(action)=>{browserOpened=action==='openBrowser';return {ok:true}}}
const test=new Function(...Object.keys(ctx),'return (async()=>{'+src+`
 assert.equal(androidApp,true)
 login.hidden=false
 let called=0
 const session={user:{id:'owner',email:'test@example.com'}}
 client={auth:{signInWithPassword:async values=>{called++;assert.equal(values.email,'test@example.com');assert.equal(values.password,'exact pass');return {data:{session}}}}}
 init=async()=>{assert.equal(user.id,'owner');main.hidden=false;loading.hidden=true}
 $('email').value='TEST@example.com';$('password').value='exact pass'
 await login.onsubmit({preventDefault(){},submitter:$('enter')})
 assert.equal(called,1);assert.equal(login.hidden,true);assert.equal(main.hidden,false);assert.equal(authBusy,false);assert.equal($('password').value,'')
 login.hidden=false;main.hidden=true
 client.auth.signInWithPassword=async()=>({error:{code:'invalid_credentials'}})
 $('password').value='wrong'
 await login.onsubmit({preventDefault(){},submitter:$('enter')})
 assert.match(notice.textContent,/did not match/);assert.equal(login.hidden,false);assert.equal($('enter').disabled,false)
 await emailLink(true);assert.match(notice.textContent,/Chrome/)
 console.log('Android login: same account session opens without reload; invalid password and recovery handled')
 })()`)
await test(...Object.values(ctx))
await w.close()
