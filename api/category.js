import claude from './claude.js'
export default function handler(req,res){
 if(req.body&&typeof req.body==='object')req.body={...req.body,mode:'category'}
 return claude(req,res)
}
