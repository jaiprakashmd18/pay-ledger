import {createClient} from '@supabase/supabase-js'
import assert from 'node:assert/strict'
let redirect
const fake=async (input,options)=>{
 const url=new URL(input)
 if(url.pathname.endsWith('/recover')){
 redirect=url.searchParams.get('redirect_to')
 return Response.json({})
 }
 if(url.pathname.endsWith('/token')){
 assert.ok(JSON.parse(options.body).code_verifier)
 return Response.json({access_token:'fake',refresh_token:'fake',expires_in:3600,token_type:'bearer',user:{id:'test'}})
 }
 throw Error('Unexpected route')
}
const c=createClient('https://demo.supabase.co','sb_publishable_fake',{global:{fetch:fake},auth:{flowType:'pkce',detectSessionInUrl:false,autoRefreshToken:false}})
const {error}=await c.auth.resetPasswordForEmail('test@example.com',{redirectTo:'https://pay-ledger-rosy.vercel.app/'})
assert.ifError(error)
const result=await c.auth.exchangeCodeForSession('fake',{flowId:new URL(redirect).searchParams.get('sb_flow_id')||undefined})
assert.ifError(result.error)
assert.equal(result.data.redirectType,'recovery')
assert.equal(result.data.user.id,'test')
console.log('Mock recovery callback passed')
