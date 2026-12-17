export default function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)||!key?.startsWith('sb_publishable_'))return res.status(503).json({configured:false})
 return res.json({url,key,ai:Boolean(process.env.GEMINI_API_KEY)})
}
