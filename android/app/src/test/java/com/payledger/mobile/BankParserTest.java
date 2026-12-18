package com.payledger.mobile;
import org.junit.Test;
import static org.junit.Assert.*;
public class BankParserTest {
 @Test public void payment(){BankParser.Payment p=BankParser.parse("ge.bog.mobilebank","BOG","Card payment 12.50 GEL at Carrefour");assertNotNull(p);assertEquals(1250,p.cents());assertEquals("Carrefour",p.merchant());}
 @Test public void sms(){BankParser.Payment location=BankParser.parse("com.google.android.apps.messaging","4444","Purchase: GEL12.34\nCard:***1234\nSample Courier ltd>City GE\nBalance:GEL40.00, USD0.00\n18.12.2026");
  assertNotNull(location);assertEquals("Sample Courier ltd",location.merchant());assertEquals(1234,location.cents());assertEquals(Long.valueOf(4000),location.balances().get("GEL"));assertEquals(Long.valueOf(0),location.balances().get("USD"));
  BankParser.Payment deposit=BankParser.parse("com.google.android.apps.messaging","4444","Deposit: GEL5.00\nSample Sender\nBalance:GEL40.00\n18.12.2026");assertNotNull(deposit);assertEquals("deposit",deposit.kind());assertEquals("Bank deposit",deposit.merchant());assertEquals(Long.valueOf(4000),deposit.balances().get("GEL"));
  BankParser.Payment outgoing=BankParser.parse("com.google.android.apps.messaging","4444","Outgoing transaction: GEL1.00\nGE00***0000GEL\nBalance:GEL39.00\n18.12.2026");assertNotNull(outgoing);assertEquals("outgoing",outgoing.kind());assertEquals("Outgoing transfer",outgoing.merchant());assertEquals(Long.valueOf(3900),outgoing.balances().get("GEL"));
  assertEquals("TBC",BankParser.parse("com.google.android.apps.messaging","TBC","Purchase 9,20 GEL").bank());}
 @Test public void bankSmsSenders(){
  BankParser.Payment bog=BankParser.parse("com.google.android.apps.messaging","4444","Payment 7.50 GEL at Carrefour");
  assertNotNull(bog);assertEquals("BOG",bog.bank());assertEquals(750,bog.cents());assertEquals("android-sms",bog.source());
  BankParser.Payment tbc=BankParser.parse("com.samsung.android.messaging","TBC","Purchase 12,30 GEL at Spar");
  assertNotNull(tbc);assertEquals("TBC",tbc.bank());assertEquals(1230,tbc.cents());assertEquals("android-sms",tbc.source());
  assertNull(BankParser.parse("com.google.android.apps.messaging","14444","Payment 7.50 GEL"));
  assertNull(BankParser.parse("com.google.android.apps.messaging","4444","Verification code 1234"));
  assertNull(BankParser.parse("com.google.android.apps.messaging","4444","Payment declined 7.50 GEL"));
  assertNull(BankParser.parse("unrelated","4444","Payment 7.50 GEL"));
 }
 @Test public void structuredSms(){
  // Synthetic fixture: no original card identifier or balance is retained.
  String message="Purchase: GEL3.45\nCard:***1234\nSample Market\nBalance: GEL99.99, USD0.00\nyou received: 2.00 PLUS\nTotal: 8.40 PLUS\n18.12.2026";
  BankParser.Payment p=BankParser.parse("com.google.android.apps.messaging","4444",message);
  assertNotNull(p);assertEquals("BOG",p.bank());assertEquals("GEL",p.cur());assertEquals(345,p.cents());assertEquals("Sample Market",p.merchant());
  assertEquals("TBC",BankParser.parse("com.google.android.apps.messaging","TBC",message).bank());
  assertNull(BankParser.parse("com.google.android.apps.messaging","4444",message+"\nVerification code 123456"));
  assertNull(BankParser.parse("com.google.android.apps.messaging","4444",message.replace("you received: 2.00 PLUS","you received: GEL2.00")));
  assertNull(BankParser.parse("com.google.android.apps.messaging","4444",message.replace("Purchase:", "Refund:")));
 }
 @Test public void tbcSmsSenderAndNonExpenses(){
  BankParser.Payment p=BankParser.parse("com.google.android.apps.messaging","TBC SMS","Purchase 9.20 GEL at Sample Market");
  assertNotNull(p);assertEquals("TBC",p.bank());assertEquals(920,p.cents());assertEquals("Sample Market",p.merchant());
  assertNull(BankParser.parse("com.google.android.apps.messaging","TBC SMS","Code: 000000\n2.00 USD payment ***1234 at Sample Streaming"));
  assertNull(BankParser.parse("com.google.android.apps.messaging","TBC SMS","2.00 USD was declined.\nNot enough funds.\nSample Streaming"));
  assertNull(BankParser.parse("com.google.android.apps.messaging","TBC SMS","Payment 25.00 GEL. Not enough funds."));
  assertNull(BankParser.parse("com.google.android.apps.messaging","TBC SMS","You've earned 0.01 GEL on your card transaction within Sample Market"));
  assertNull(BankParser.parse("com.google.android.apps.messaging","TBC SMS","Sample buy order has been executed successfully."));
  assertNull(BankParser.parse("com.google.android.apps.messaging","TBC SMS","Payment 12.00 GEL pending"));
  assertNull(BankParser.parse("com.google.android.apps.messaging","TBC SMS OTHER","Purchase 9.20 GEL"));
 }
 @Test public void safety(){assertNull(BankParser.parse("unrelated","BOG","Payment 12 GEL"));assertNull(BankParser.parse("ge.bog.mobilebank","BOG","OTP code 12345 payment 12 GEL"));assertNull(BankParser.parse("ge.bog.mobilebank","BOG","Payment 12 GEL balance 80 GEL"));assertNull(BankParser.parse("ge.bog.mobilebank","BOG","Payment declined 12 GEL"));}
}
