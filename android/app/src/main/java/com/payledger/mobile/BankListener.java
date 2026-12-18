package com.payledger.mobile;
import android.service.notification.*;
import android.app.Notification;
import android.os.Bundle;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;
public class BankListener extends NotificationListenerService {
 @Override public void onNotificationPosted(StatusBarNotification sbn){
  if(!QueueStore.enabled(this))return;String owner=QueueStore.owner(this);if(owner.isEmpty())return;
  Notification n=sbn.getNotification();if((n.flags&Notification.FLAG_GROUP_SUMMARY)!=0)return;
  Bundle b=n.extras;if(b==null)return;
  String title=String.valueOf(b.getCharSequence(Notification.EXTRA_TITLE,"")), body=String.valueOf(b.getCharSequence(Notification.EXTRA_BIG_TEXT,b.getCharSequence(Notification.EXTRA_TEXT,"")));
  BankParser.Payment p=BankParser.parse(sbn.getPackageName(),title,body);if(p==null)return;
  try{
   byte[] hash=MessageDigest.getInstance("SHA-256").digest((sbn.getKey()+"|"+sbn.getPostTime()+"|"+p.bank()+"|"+p.cents()+"|"+p.cur()).getBytes(StandardCharsets.UTF_8));
   StringBuilder id=new StringBuilder();for(byte v:hash)id.append(String.format("%02x",v&255));
   JSONObject x=new JSONObject().put("id",id.toString()).put("bank",p.bank()).put("cur",p.cur()).put("cents",p.cents()).put("merchant",p.merchant()).put("source",p.source()).put("capturedAt",sbn.getPostTime()).put("kind",p.kind()).put("balances",new JSONObject(p.balances()));
   QueueStore.add(this,owner,x);
  }catch(Exception ignored){/* Do not log private notification data. */}
 }
}
