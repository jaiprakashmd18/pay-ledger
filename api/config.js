export const publicConfig=()=>({url:process.env.SUPABASE_URL||'https://xiwuxeoxjkwtvsjiwrnm.supabase.co',key:process.env.SUPABASE_PUBLISHABLE_KEY||'sb_publishable_1cdnkJzaafH2vFoTeXLnrg_cpby6cwG'})
export default function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 const {url,key}=publicConfig()
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)||!key?.startsWith('sb_publishable_'))return res.status(503).json({configured:false})
 return res.json({url,key,ai:Boolean(process.env.ANTHROPIC_API_KEY),passkeys:process.env.PASSKEYS_ENABLED==='true'})
}
