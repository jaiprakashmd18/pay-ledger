package com.payledger.mobile;
import android.content.*;
import android.security.keystore.*;
import android.util.Base64;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import java.security.KeyStore;
import org.json.*;
final class QueueStore {
 static android.content.SharedPreferences prefs(Context c){return c.getSharedPreferences("private_capture",Context.MODE_PRIVATE);}
 static String owner(Context c){return prefs(c).getString("owner","");}
 static boolean enabled(Context c){return prefs(c).getBoolean("enabled",false)&&prefs(c).getInt("captureSchema",0)==2;}
 static synchronized void bind(Context c,String owner){if(!owner.equals(owner(c)))prefs(c).edit().putString("owner",owner).putBoolean("enabled",false).commit();}
 static synchronized void enable(Context c,boolean value){prefs(c).edit().putBoolean("enabled",value).putInt("captureSchema",2).commit();}
 static SecretKey key() throws Exception {
  KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
  if(!store.containsAlias("payledger_capture")){KeyGenerator kg=KeyGenerator.getInstance("AES","AndroidKeyStore");kg.init(new KeyGenParameterSpec.Builder("payledger_capture",KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());return kg.generateKey();}
  return (SecretKey)store.getKey("payledger_capture",null);
 }
 static synchronized JSONArray load(Context c,String owner)throws Exception {
  String data=prefs(c).getString("q_"+owner,"");if(data.isEmpty())return new JSONArray();
  String[] p=data.split(":",2);Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(p[0],Base64.NO_WRAP)));cipher.updateAAD(owner.getBytes(java.nio.charset.StandardCharsets.UTF_8));return new JSONArray(new String(cipher.doFinal(Base64.decode(p[1],Base64.NO_WRAP)),java.nio.charset.StandardCharsets.UTF_8));
 }
 static synchronized void write(Context c,String owner,JSONArray q)throws Exception{
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key());cipher.updateAAD(owner.getBytes(java.nio.charset.StandardCharsets.UTF_8));String value=Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(cipher.doFinal(q.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)),Base64.NO_WRAP);if(!prefs(c).edit().putString("q_"+owner,value).commit())throw new Exception("Storage unavailable");
 }
 static synchronized void add(Context c,String owner,JSONObject event)throws Exception{
  if(!enabled(c)||!owner.equals(owner(c)))return;
  JSONArray q=load(c,owner);for(int i=0;i<q.length();i++){JSONObject x=q.getJSONObject(i);if(x.getString("id").equals(event.getString("id")))return;}
  if(q.length()>=500)return;q.put(event);write(c,owner,q);
 }
 static synchronized void ack(Context c,String owner,JSONArray ids)throws Exception{
  JSONArray old=load(c,owner),next=new JSONArray();java.util.HashSet<String> set=new java.util.HashSet<>();for(int i=0;i<ids.length();i++)set.add(ids.getString(i));for(int i=0;i<old.length();i++){JSONObject e=old.getJSONObject(i);if(!set.contains(e.getString("id")))next.put(e);}write(c,owner,next);
 }
}
