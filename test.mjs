import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
const a='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
await db.exec(`create schema auth;create role authenticated;create role anon;
create table auth.users(id uuid primary key);
insert into auth.users values ('${a}'),('${b}');
create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid',true)::uuid $$;
grant usage on schema auth to authenticated;`)
await db.exec(readFileSync('supabase/migrations/202612180001_ledgers.sql','utf8'))
const q=async s=>(await db.query(s)).rows
await db.exec("set role anon")
await assert.rejects(q('select * from ledgers'),/permission denied/)
await db.exec(`reset role;set role authenticated;set test.uid='${a}'`)
const [first]=await q(`insert into ledgers(owner) values ('${a}') returning *`)
const write=`update ledgers set revision=gen_random_uuid(),contents='{"items":[{"n":"private"}],"limits":{"2027-02":2500}}' where owner='${a}' and revision='${first.revision}' returning *`
assert.equal((await q(write)).length,1)
assert.deepEqual(await q(write),[])
await db.exec(`set test.uid='${b}'`)
assert.deepEqual(await q('select * from ledgers'),[])
await assert.rejects(q(`insert into ledgers(owner) values('${a}')`),/row-level security/)
assert.deepEqual(await q(`update ledgers set contents='{"items":[],"limits":{}}' where owner='${a}' returning *`),[])
await q(`insert into ledgers(owner) values('${b}')`)
await assert.rejects(q(`update ledgers set owner='${a}'`),/permission denied/)
await assert.rejects(q('delete from ledgers'),/permission denied/)
assert.equal((await q('select * from ledgers'))[0].owner,b)
await db.exec(`set test.uid='${a}'`)
assert.equal((await q('select * from ledgers'))[0].contents.items[0].n,'private')
await db.close()
console.log('Passed anonymous denial, owner reads, private writes, stale revisions, forged inserts, reassignment and delete denial')
import config from './api/config.js'
import category from './api/category.js'
const res={status(n){this.code=n;return this},json(o){this.body=o},setHeader(){},end(){}}
process.env.SUPABASE_URL='https://demo.supabase.co'
process.env.SUPABASE_PUBLISHABLE_KEY='sb_secret_fake'
config({},res)
assert.equal(res.code,503)
process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_fake'
process.env.ANTHROPIC_API_KEY='private-test'
config({},res)
assert.deepEqual(res.body,{url:process.env.SUPABASE_URL,key:'sb_publishable_fake',ai:true,passkeys:false})
await category({headers:{},method:'POST'},res)
assert.equal(res.code,401)
console.log('Passed public configuration checks and unauthenticated AI rejection')
