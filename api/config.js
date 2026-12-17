export default function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 const url=process.env.SUPABASE_URL||'https://xiwuxeoxjkwtvsjiwrnm.supabase.co'
 const key=process.env.SUPABASE_PUBLISHABLE_KEY||'sb_publishable_1cdnkJzaafH2vFoTeXLnrg_cpby6cwG'
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)||!key?.startsWith('sb_publishable_'))return res.status(503).json({configured:false})
 return res.json({url,key,ai:Boolean(process.env.GEMINI_API_KEY && process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY)})
}
