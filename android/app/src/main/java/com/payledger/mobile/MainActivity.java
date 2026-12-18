package com.payledger.mobile;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import androidx.webkit.*;
import java.util.Collections;
import org.json.*;
public class MainActivity extends Activity {
 static final String ORIGIN="https://pay-ledger-rosy.vercel.app";
 WebView web;
 boolean access(){if(android.os.Build.VERSION.SDK_INT>=27)return getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(new ComponentName(this,BankListener.class));String s=Settings.Secure.getString(getContentResolver(),"enabled_notification_listeners");return s!=null&&java.util.Arrays.asList(s.split(":")).contains(new ComponentName(this,BankListener.class).flattenToString());}
 @Override public void onCreate(Bundle b){super.onCreate(b);web=new WebView(this);setContentView(web);
  web.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});
  web.getSettings().setJavaScriptEnabled(true);web.getSettings().setUserAgentString(web.getSettings().getUserAgentString()+" PayLedgerAndroid/1.1.0");CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);web.setWebChromeClient(new WebChromeClient());web.getSettings().setDomStorageEnabled(true);web.getSettings().setAllowFileAccess(false);web.getSettings().setAllowContentAccess(false);web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  web.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){Uri u=r.getUrl();if("https".equals(u.getScheme())&&"pay-ledger-rosy.vercel.app".equals(u.getHost())&&u.getPort()==-1)return false;if(r.isForMainFrame()&&r.hasGesture()&&("https".equals(u.getScheme())||"mailto".equals(u.getScheme())))try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){}return true;}});
  if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))WebViewCompat.addWebMessageListener(web,"PayLedgerNative",Collections.singleton(ORIGIN),(v,message,origin,main,reply)->{if(main&&"https".equals(origin.getScheme())&&"pay-ledger-rosy.vercel.app".equals(origin.getHost())&&(origin.getPort()==-1||origin.getPort()==443))handle(message.getData(),reply);});
  web.loadUrl(ORIGIN+"/");
 }
 void handle(String raw,JavaScriptReplyProxy reply){
  JSONObject out=new JSONObject();try{
   JSONObject q=new JSONObject(raw);out.put("requestId",q.getString("requestId"));String action=q.getString("action"),owner=q.optString("owner");
   if(action.equals("openBrowser")){startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(ORIGIN+"/")));}
   else if(action.equals("unbind")){QueueStore.bind(this,"");}
   else if(action.equals("bind")){if(!owner.matches("[0-9a-fA-F-]{36}"))throw new Exception();QueueStore.bind(this,owner);}
   else{
    if(owner.isEmpty()||!owner.equals(QueueStore.owner(this)))throw new Exception();
    switch(action){
     case "enable":new AlertDialog.Builder(this).setTitle("Automatic payment capture").setMessage("Android notification access can see notifications from all apps. Pay Ledger only processes supported BOG/TBC payment alerts and bank SMS notifications from 4444 (BOG) or TBC SMS, ignores security codes, and stores extracted transaction fields and supported BOG reported balances privately until you open the app. Deposits and outgoing transfers await classification. No raw SMS or direct bank access.").setNegativeButton("Cancel",null).setPositiveButton("Continue",(d,w)->{if(owner.equals(QueueStore.owner(this))){QueueStore.enable(this,true);startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));}}).show();break;
     case "disable":QueueStore.enable(this,false);break;
     case "pull":out.put("events",QueueStore.load(this,owner));break;
     case "ack":QueueStore.ack(this,owner,q.getJSONArray("ids"));break;
     case "status":break;
     default:throw new Exception();
    }
   }
   out.put("ok",true).put("enabled",QueueStore.enabled(this)).put("access",access());
  }catch(Exception e){try{out.put("ok",false);}catch(Exception ignored){}}
  reply.postMessage(out.toString());
 }
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
}
