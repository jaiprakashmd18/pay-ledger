package com.payledger.mobile;
import org.junit.Test;
import static org.junit.Assert.*;
public class BankParserTest {
 @Test public void payment(){BankParser.Payment p=BankParser.parse("ge.bog.mobilebank","BOG","Card payment 12.50 GEL at Carrefour");assertNotNull(p);assertEquals(1250,p.cents());assertEquals("Carrefour",p.merchant());}
 @Test public void sms(){assertEquals("TBC",BankParser.parse("com.google.android.apps.messaging","TBC","Purchase 9,20 GEL").bank());}
 @Test public void safety(){assertNull(BankParser.parse("unrelated","BOG","Payment 12 GEL"));assertNull(BankParser.parse("ge.bog.mobilebank","BOG","OTP code 12345 payment 12 GEL"));assertNull(BankParser.parse("ge.bog.mobilebank","BOG","Payment 12 GEL balance 80 GEL"));assertNull(BankParser.parse("ge.bog.mobilebank","BOG","Payment declined 12 GEL"));}
}
