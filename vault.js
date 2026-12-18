// Owner-bound, authenticated ciphertext. No financial contents or passphrase stored in plaintext.
const bytesToString=bytes=>{let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(s)}
const stringToBytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
const encoder=new TextEncoder()
const iterations=310000
export async function deriveVault(passphrase,salt=crypto.getRandomValues(new Uint8Array(16))){
 if(typeof passphrase!=='string'||passphrase.length<12)throw Error('Use a passphrase of at least 12 characters.')
 const material=await crypto.subtle.importKey('raw',encoder.encode(passphrase),'PBKDF2',false,['deriveKey'])
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 return {key,salt:bytesToString(salt)}
}
export async function sealVault(vault,owner,payload){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode('pay-ledger-v1:'+owner)},vault.key,encoder.encode(JSON.stringify(payload)))
 return {version:1,salt:vault.salt,iv:bytesToString(iv),cipher:bytesToString(new Uint8Array(cipher))}
}
export async function openVault(passphrase,owner,packet){
 if(packet.version!==1)throw Error('Unknown encrypted draft format.')
 const salt=stringToBytes(packet.salt),iv=stringToBytes(packet.iv)
 if(salt.length!==16||iv.length!==12)throw Error('Invalid encrypted draft.')
 const vault=await deriveVault(passphrase,salt)
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:encoder.encode('pay-ledger-v1:'+owner)},vault.key,stringToBytes(packet.cipher))
 return {vault,payload:JSON.parse(new TextDecoder().decode(raw))}
}
