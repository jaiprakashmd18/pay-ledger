package com.payledger.mobile;
import java.util.Locale;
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
 static record Payment(String bank,String cur,long cents,String merchant,String source){}
 static Payment structuredPurchase(String bank,String body,String source){
  // A labelled purchase amount is authoritative for this format. Balance and
  // loyalty metadata are intentionally discarded rather than treated as expenses.
  String[] lines=body.trim().split("\\R");
  if(lines.length<3||!lines[0].matches("(?iu)^purchase:\\s*.+$"))return null;
  Matcher amount=AMOUNT.matcher(lines[0].substring(lines[0].indexOf(':')+1).trim());
  if(!amount.matches()||!lines[1].trim().matches("(?iu)^card:\\s*[*x•]+\\d{2,4}$"))return null;
  String merchant=lines[2].trim();
  // BOG can append a terminal location after a greater-than separator.
  // Keep only the merchant name; location and identifiers are unnecessary.
  if(REJECT.matcher(merchant).find())return null;
  if(merchant.contains(">"))merchant=merchant.substring(0,merchant.indexOf('>')).trim();
  if(!merchant.matches("[\\p{L}\\p{M} .&'_-]{2,60}")||REJECT.matcher(merchant).find())return null;
  for(int i=3;i<lines.length;i++){
   String line=lines[i].trim();
   if(line.isEmpty()||line.matches("(?iu)^(you received|total):\\s*\\d+(?:[.,]\\d{1,2})?\\s*PLUS$")||line.matches("^(?:Date:\\s*)?\\d{2}[./]\\d{2}[./]\\d{4}$"))continue;
   if(line.matches("(?iu)^balance:\\s*[\\p{L}\\p{N} .,₾$€£-]+$")){
    String rest=line.substring(line.indexOf(':')+1);
    // Only accept balance metadata that consists of currency amounts, not prose.
    Matcher balances=AMOUNT.matcher(rest);String remaining=balances.replaceAll("").replace(",","").trim();
    if(remaining.isEmpty())continue;
   }
   return null;
  }
  try{
   String cur=currency(amount.group(1)!=null?amount.group(1):amount.group(4));
   String number=amount.group(2)!=null?amount.group(2):amount.group(3);
   long cents=new BigDecimal(number.replace(',','.')).movePointRight(2).longValueExact();
   if(cents<=0||cents>100000000)return null;
   return new Payment(bank,cur,cents,merchant,source);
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
   return new Payment(bank,cur,cents,merchant,source);
  }catch(Exception e){return null;}
 }
}
