# Pay Ledger 3.0 — Financial Intelligence

Vercel + Supabase, private per-user JSON ledgers with row-level security and optimistic revision checks. Existing expense records default to GEL and do not need migration. Apple Pay #BOG/ and #TBC/ links continue to work. No bank credentials are collected.

## Setup
- Existing Supabase migration must remain applied. Maintain email confirmation and redirect URLs.
- Server-only Vercel secret `ANTHROPIC_API_KEY` enables Claude. Optional `CLAUDE_MODEL` defaults to claude-haiku-4-5-20251001. `CLAUDE_ALLOWED_EMAILS` is comma-separated, default jaiprakashmdofficial@gmail.com. Only confirmed, explicitly allowed accounts can call Claude. Set a workspace spend limit with Anthropic before enabling; instance-local throttling is not a distributed billing limit. Never put the key in client-side code, repository, logs or public variables. Claude receives only an explicitly approved merchant, selected receipt, or question + aggregate monthly data. Redeploy after setting env variables.
- Optional passkeys require enabling passkey authentication in Supabase Auth (relying party ID pay-ledger-rosy.vercel.app, matching HTTPS origin), then setting `PASSKEYS_ENABLED=true` in Vercel. Test real device registration and login before rolling out.
- Use manual opening balances, transaction entry, or Apple Pay capture. Bank balances are not verified; the app does not connect directly to bank accounts.
- NBG public reference rates display on request. No rates are fabricated when the server is unavailable.
- Offline editing runs in the open authenticated tab. Opt in to AES-GCM/PBKDF2 encrypted draft storage with a separate 12+ character passphrase. The passphrase/key remain in memory, only authenticated ciphertext is persisted locally, and recovery requires the same signed-in account and unchanged ledger revision. Cold-start offline authentication and concurrent draft merging are not implemented. If encryption is off, closing the tab loses unsynced edits.
- Excel-compatible SpreadsheetML (.xml), CSV, and print-to-PDF reports; transaction types and currencies retained. Plans track progress separately, not actual transfers. Recurring detection is a suggestion, not automatic posting or background notifications.

## Validation
Node 24: npm ci && npm test && npm run build. Tests cover isolated database access policies, recovery, legacy dates/currencies/shortcuts, income/transfer totals, validation, exports and DOM interactions. Passkeys, Claude billing and iPhone automation require configured services.

## Financial Intelligence
- Calendar, global transaction search, allowance estimates based on entered balances and upcoming recurring bills, optional reserves, salary countdown, and an indicative budget/commitments score. No automatic bank feed or future income assumption. Bill reminders appear in-app, not as push notifications.
- Card nicknames tag expenses within BOG/TBC, without storing card numbers or separating bank balances. Archive preserves past activity. Custom categories are per account.
- Receipt attachments are compressed previews saved inside the existing private ledger, with a conservative storage cap; not external file storage.
- Sharing creates a selected split expense summary via the device share sheet or a downloaded text file, never gives another user access to the private ledger. No live shared account or revocable recipient access.
- Mobile navigation dock, swipe-to-open editor (deletion requires confirmation), three local palettes and app emblems. iOS home-screen icon may require re-adding the web app; haptics depend on browser support.

## Android companion (test APK)
GitHub Actions → Android APK → Pay-Ledger-Android artifact. Unzip and install Pay-Ledger.apk on Android 8+. This is a debug-signed build for testing, not a Play Store release. Sign in with the same Pay Ledger account, then Profile → Automatic Android tracking → Enable notification access. Allow Pay Ledger in Android settings. The listener captures supported BOG/TBC payment alerts from their bank apps or known SMS sender notifications, without reading the SMS inbox. Amount, currency, optional merchant, bank and time are encrypted locally, and sync automatically while the signed-in web dashboard is open. No raw notification messages or OTPs are uploaded. Capture is opt-in, stops on sign-out or disable, and account queues are isolated. Alerts are unverified, only straightforward supported messages are parsed; missing, redacted or ambiguous alerts may be skipped. Queue is limited to 500 items per account. The iPhone web app and Apple Pay shortcuts remain unchanged. Test actual bank notification formats and permission behavior on a real Android phone before relying on totals.


### Android 1.1.0 — bank-alert intelligence
Re-enable notification capture after upgrading: the new consent includes BOG SMS balances. Confirmed supported purchases are imported; BOG deposits and outgoing transfers go to Wallets → Review bank alerts for income/expense/internal-transfer classification. Potential cross-source duplicates go to review instead of silently disappearing. Wallet cards show independently timestamped, last-reported BOG balances, never replacing calculated ledger balances. Sender 4444 and TBC SMS are recognized, but TBC's confirmed payment/balance format still needs real-device validation. OTP, declined, rewards and stock-order alerts are excluded. New records use the notification arrival date; no SMS inbox import or direct bank API. Capture while closed depends on Android notification access and background restrictions; cloud sync happens while the signed-in app is open. User-confirmed classifications and sanitized snapshots are saved to the same private ledger.


## Pay Ledger 4.0 interface
The homepage shows the total recorded wallet balance in the selected currency (not a live bank balance), monthly spending, budget usage and wallet summaries. Balance and monthly expenses stay distinct; currencies are never added together. The six-month income/expense chart supports month selection. Mobile navigation is a floating five-tab dock, with an independent header add button. Account details and sign-out are under Profile. Claude's response and current question appear as chat bubbles; no conversation history is transmitted. Reduced-motion preferences are respected for the balance animation and loading placeholders. All existing account, Apple Pay, Android capture, offline and transaction features use the same backend.


## Pay Ledger 5.0
- New local-first salary estimates (GEL gross, entered hours/rates/bonus), daily and seven-day summaries, spending pace forecast after seven tracking days, and possible recurring payment detection. Estimates never post income.
- In-app alerts for upcoming/overdue recurring bills, budget usage and pending bank reviews. No background push.
- Statement review supports CSV and local text extraction from PDFs (up to 5 MB/30 pages; PDF.js, no raw document upload). Only explicit signed text rows are suggested; scanned or unsupported formats require CSV/manual reformatting. Preview and select transactions, potential matches unchecked. Dates restricted to the supported ledger range. Actual bank format/device testing is still required.
- Recently deleted transaction recovery (last 20), visual privacy mode, sign-out lock, optional existing passkeys if configured, local widget reordering/hiding, OLED mode, mobile bottom sheets and quick actions. Visual masking is not authentication and sign-out stops Android capture. No new native biometric lock.
- No direct bank connection or changes to underlying database schema. TBC successful SMS has not been verified with a real sample.

### BOG statement parser
English A4 card report: Date, Details, GEL/USD/EUR/GBP. Use positioned PDF.js text, not extraction order; row date and currency-column posted amount are authoritative, with description amount cross-check. Skip balance/header/footer lines and exclude explicit foreign-exchange and savings movements because the current ledger cannot model cross-currency or savings-vault transfers. Flag transfer, credit and adjustment rows for review; never assume income/expense classification is final. Import from 2000 onward with historical month navigation; existing start date for automatic alerts is unchanged. No original statement, customer names, account IDs or actual sample transaction data is committed. All PDFs processed locally; imported selections only are saved. Opening balances remain manual.

### TBC statement parser
Georgian landscape account report: date (თარიღი), description (დანიშნულება), additional info, outgoing (გასული თანხა), incoming (შემოსული თანხა), balance (ბალანსი). Determine currency from the opening-balance summary; use the posted debit/credit columns and validate the running balance. Explicit own-account, deposit and exchange movements are excluded; transfers, P2P and credit movements are flagged for manual review. No account numbers, remitter names or source statement data retained in the repository.

### 5.1: Statement import and dashboard
PDF and XLSX are the main upload options; CSV and the downloadable Excel-compatible CSV template remain available in the expandable manual table section. XLSX recognizes the BOG Details/Transactions layout and the TBC Summary/bilingual transaction layout. Posted currency or paid-in/paid-out columns determine amounts. TBC running balances are checked. Internal savings/FX movements are excluded, and all XLSX/PDF rows require explicit selection. Other workbooks can use the first worksheet with Date, Amount, Currency, Merchant and Type columns. Numeric Excel dates and ISO/DD/MM/YYYY dates are supported. Maximum 5 MB XLSX; formula cells, encrypted files, legacy binary XLS and unsupported layouts are rejected. No bank statement is uploaded to AI; the app saves only explicitly selected rows to the user's ledger. The overview uses a compact balance card, separate monthly summary, and a clearer transaction review with a persistent selection count.

Use **Select all new** to bulk select valid transactions, including rows with review warnings. Invalid and exact/possible duplicate rows are skipped; duplicates may still be individually reviewed and selected. A final confirmation shows the flagged count.

### Android 1.1.1 — system bar layout
The native WebView now sits inside an inset-aware FrameLayout. Android 11+ reserves actual status/navigation bar, display cutout and keyboard insets; Android 8–10 uses standard decor fitting. The dark green system-bar background uses light system icons. This requires an APK update, not just a dashboard refresh.
