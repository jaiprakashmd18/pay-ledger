// Only deploy behind Sites authenticated identity headers.
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const response=(data,status=200)=>Response.json(data,{status,headers});
const valid=data=>data && Array.isArray(data.items)&&data.items.every(x=>
 x&&Number.isSafeInteger(x.id)&&Number.isSafeInteger(x.a)&&x.a>0&&['BOG','TBC'].includes(x.b)&&
 ['s','n','c','d'].every(k=>typeof x[k]==='string')&&/^\d{4}-\d{2}-\d{2}$/.test(x.d))&&
 data.limits&&typeof data.limits==='object'&&!Array.isArray(data.limits)&&Object.entries(data.limits).every(([k,v])=>/^\d{4}-\d{2}$/.test(k)&&Number.isSafeInteger(v)&&v>=0);
export default {async fetch(req,env){
 const url=new URL(req.url),owner=req.headers.get('oai-authenticated-user-id');
 if(!owner)return new Response('<a target="_top" href="/signin-with-chatgpt?return_to=%2F">Sign in to Tap Ledger</a>',{status:401,headers:{...headers,'Content-Type':'text/html'}});
 if(url.pathname==='/'&&req.method==='GET')return new Response(page,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
 if(url.pathname!=='/ledger')return response({},404);
 const db=env.DB;
 if(req.method==='GET'){
  await db.prepare("INSERT OR IGNORE INTO ledgers(owner,revision,contents) VALUES(?,?,?)").bind(owner,crypto.randomUUID(),'{"items":[],"limits":{}}').run();
  const row=await db.prepare('SELECT contents,revision FROM ledgers WHERE owner=?').bind(owner).first();
  return response({data:JSON.parse(row.contents),revision:row.revision,email:req.headers.get('oai-authenticated-user-email')||'Signed in'});
 }
 if(req.method!=='PUT'||req.headers.get('Origin')!==url.origin||req.headers.get('Content-Type')!=='application/json')return response({},403);
 const raw=await req.text();
 if(raw.length>1500000)return response({},413);
 let obj;try{obj=JSON.parse(raw)}catch{return response({},400)}
 if(!valid(obj?.data)||typeof obj.revision!=='string')return response({},400);
 const revision=crypto.randomUUID();
 const result=await db.prepare('UPDATE ledgers SET contents=?,revision=? WHERE owner=? AND revision=?').bind(JSON.stringify(obj.data),revision,owner,obj.revision).run();
 return result.meta.changes===1?response({revision}):response({},409);
}};
