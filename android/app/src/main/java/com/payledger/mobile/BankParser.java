package com.payledger.mobile;
import java.util.Locale;
import java.util.Map;
import java.util.HashMap;
import java.util.regex.*;
import java.math.BigDecimal;
final class BankParser {
 static final Pattern AMOUNT=Pattern.compile("(?iu)(?<![\\p{L}\\d])(?:(GEL|USD|EUR|GBP|₾|\\$|€|£|ლარი)\\s*(\\d+(?:[.,]\\d{1,2})?)|(\\d+(?:[.,]\\d{1,2})?)\\s*(GEL|USD|EUR|GBP|₾|\\$|€|£|ლარი))(?![\\p{L}\\d])");
 static final Pattern PAYMENT=Pattern.compile("(?iu)\\b(payment|purchase|paid|spent|charged|card transaction)\\b|გადახდ|შეძენ");
 static final Pattern REJECT=Pattern.compile("(?iu)\\b(otp|verification|code|password|declined|failed|refund|credited|received|transfer|cashback|balance|reversed|cancelled|canceled|earned|reward|rewards|pending|unsuccessful|insufficient|not enough funds|buy order|sell order)\\b|კოდი|პაროლი|უარყოფ|დაბრუნ|ჩარიცხვ|გადარიცხვ|ნაშთი");
 static String bank(String pkg,String title){
  if(pkg.equals("ge.bog.mobilebank"))return "BOG";
  if(pkg.equals("com.icomvision.bsc.tbc"))return "TBC";
  if(!pkg.equals("com.google.android.apps.messaging")&&!pkg.equals("com.samsung.android.messaging")&&!pkg.equals("com.android.mms"))return null;
  String sender=title.trim().toLowerCase(Locale.ROOT);
  if(sender.equals("4444")||sender.equals("bog")||sender.equals("bank of georgia")||sender.equals("საქართველოს ბანკი"))return "BOG";
  if(sender.equals("tbc")||sender.equals("tbc sms")||sender.equals("tbc bank")||sender.equals("თიბისი ბანკი"))return "TBC";
  return null;
 }
 static String currency(String s){switch(s.toUpperCase(Locale.ROOT)){case "₾":case "ლარი":return "GEL";case "$":return "USD";case "€":return "EUR";case "£":return "GBP";default:return s.toUpperCase(Locale.ROOT);}}
 static record Payment(String bank,String cur,long cents,String merchant,String source,String kind,Map<String,Long> balances){}
 static long cents(Matcher m){
  return new BigDecimal((m.group(2)!=null?m.group(2):m.group(3)).replace(',','.')).movePointRight(2).longValueExact();
 }
 static String cur(Matcher m){return currency(m.group(1)!=null?m.group(1):m.group(4));}
 static Payment structuredPurchase(String bank,String body,String source){
  String[] lines=body.trim().split("\\R");
  if(lines.length<3)return null;
  Matcher label=Pattern.compile("(?iu)^(purchase|deposit|outgoing transaction):\\s*(.+)$").matcher(lines[0].trim());
  if(!label.matches())return null;
  String kind=switch(label.group(1).toLowerCase(Locale.ROOT)){case "deposit"->"deposit";case "outgoing transaction"->"outgoing";default->"expense";};
  if(!kind.equals("expense")&&!bank.equals("BOG"))return null;
  Matcher amount=AMOUNT.matcher(label.group(2).trim());
  if(!amount.matches())return null;
  String merchant;
  int meta;
  if(kind.equals("expense")){
   if(!lines[1].trim().matches("(?iu)^card:\\s*[*x•]+\\d{2,4}$"))return null;
   merchant=lines[2].trim();
   if(REJECT.matcher(merchant).find())return null;
   if(merchant.contains(">"))merchant=merchant.substring(0,merchant.indexOf('>')).trim();
   if(!merchant.matches("[\\p{L}\\p{M} .&'_-]{2,60}")||REJECT.matcher(merchant).find())return null;
   meta=3;
  }else{
   String detail=lines[1].trim();
   if(kind.equals("deposit")?!detail.matches("[\\p{L}\\p{M} .&'_-]{2,100}"):!detail.matches("(?iu)^GE\\d{2}[*x•]+\\d{2,4}(?:GEL|USD|EUR|GBP)$"))return null;
   if(REJECT.matcher(detail).find())return null;
   merchant=kind.equals("deposit")?"Bank deposit":"Outgoing transfer";meta=2;
  }
  Map<String,Long> balances=new HashMap<>();
  boolean sawBalance=false;
  try{
   for(int i=meta;i<lines.length;i++){
    String line=lines[i].trim();
    if(line.isEmpty()||line.matches("^(?:Date:\\s*)?\\d{2}[./]\\d{2}[./]\\d{4}$"))continue;
    if(kind.equals("expense")&&line.matches("(?iu)^(you received|total):\\s*\\d+(?:[.,]\\d{1,2})?\\s*PLUS$"))continue;
    if(line.matches("(?iu)^balance:\\s*.+$")&&!sawBalance){
     sawBalance=true;
     String rest=line.substring(line.indexOf(':')+1).trim();
     Matcher m=AMOUNT.matcher(rest);int end=0;
     while(m.find()){
      String gap=rest.substring(end,m.start()).trim();
      if(end==0?!gap.isEmpty():!gap.equals(","))return null;
      long n=cents(m);String c=cur(m);
      if(n<0||n>100000000000L||balances.put(c,n)!=null)return null;
      end=m.end();
     }
     if(end==0||!rest.substring(end).trim().isEmpty())return null;
     continue;
    }
    return null;
   }
   if(!kind.equals("expense")&&!sawBalance)return null;
   long n=cents(amount);if(n<=0||n>100000000)return null;
   return new Payment(bank,cur(amount),n,merchant,source,kind,bank.equals("BOG")&&source.equals("android-sms")?java.util.Collections.unmodifiableMap(new HashMap<>(balances)):java.util.Collections.emptyMap());
  }catch(Exception e){return null;}
 }
 static Payment parse(String pkg,String title,String body){
  String bank=bank(pkg,title);if(bank==null||body.length()>1500)return null;
  String source=pkg.equals("ge.bog.mobilebank")||pkg.equals("com.icomvision.bsc.tbc")?"android-notification":"android-sms";
  if(REJECT.matcher(title).find())return null;
  Payment structured=structuredPurchase(bank,body,source);if(structured!=null)return structured;
  String content=title+" "+body;if(REJECT.matcher(content).find()||!PAYMENT.matcher(content).find())return null;
  Matcher m=AMOUNT.matcher(body);if(!m.find())return null;
  String cur=currency(m.group(1)!=null?m.group(1):m.group(4));
  String number=m.group(2)!=null?m.group(2):m.group(3);if(m.find())return null;
  try{
   long cents=new BigDecimal(number.replace(',','.')).movePointRight(2).longValueExact();
   if(cents<=0||cents>100000000)return null;
   String merchant="Bank payment";
   Matcher shop=Pattern.compile("(?iu)(?:merchant:|ობიექტი:|\\bat\\s+)([^;\\n,]{2,60})").matcher(body);
   if(shop.find()){String candidate=shop.group(1).trim();if(candidate.matches("[\\p{L}\\p{M} .&'_-]{2,60}")&&!REJECT.matcher(candidate).find())merchant=candidate;}
   return new Payment(bank,cur,cents,merchant,source,"expense",java.util.Collections.emptyMap());
  }catch(Exception e){return null;}
 }
}
