export default async function handler(req,res){
 if(req.method!=='GET')return res.status(405).end()
 try{
 const r=await fetch('https://nbg.gov.ge/gw/api/ct/monetarypolicy/currencies/en/json/',{signal:AbortSignal.timeout(7000)})
 if(!r.ok)throw Error()
 const data=(await r.json())[0],rates={GEL:1}
 for(const code of ['USD','EUR','GBP']){
  const x=data.currencies.find(x=>x.code===code),rate=Number(x.rate)/Number(x.quantity)
  if(!Number.isFinite(rate)||rate<=0)throw Error()
  rates[code]=rate
 }
 res.setHeader('Cache-Control','public, s-maxage=3600, stale-while-revalidate=600')
 return res.json({rates,date:String(data.date||'').slice(0,10),source:'National Bank of Georgia'})
 }catch{return res.status(503).json({error:'Exchange rates are currently unavailable.'})}
}
