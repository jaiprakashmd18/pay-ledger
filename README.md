# Pay Ledger 2.0

Vercel + Supabase, private per-user JSON ledgers with row-level security and optimistic revision checks. Existing expense records default to GEL and do not need migration. Apple Pay #BOG/ and #TBC/ links continue to work. No bank credentials are collected.

## Setup
- Existing Supabase migration must remain applied. Maintain email confirmation and redirect URLs.
- Server-only Vercel secret `ANTHROPIC_API_KEY` enables Claude. Optional `CLAUDE_MODEL` defaults to claude-haiku-4-5-20251001. `CLAUDE_ALLOWED_EMAILS` is comma-separated, default jaiprakashmdofficial@gmail.com. Only confirmed, explicitly allowed accounts can call Claude. Set a workspace spend limit with Anthropic before enabling; instance-local throttling is not a distributed billing limit. Never put the key in client-side code, repository, logs or public variables. Claude receives only an explicitly approved merchant, selected receipt, or question + aggregate monthly data. Redeploy after setting env variables.
- Optional passkeys require enabling passkey authentication in Supabase Auth (relying party ID pay-ledger-rosy.vercel.app, matching HTTPS origin), then setting `PASSKEYS_ENABLED=true` in Vercel. Test real device registration and login before rolling out.
- Bank data connections are unconnected until a registered Open Banking integration and consent are provisioned. Use manual opening balances, transaction entry, or Apple Pay capture meanwhile. Bank balances are not verified.
- NBG public reference rates display on request. No rates are fabricated when the server is unavailable.
- Offline editing is limited to the open authenticated tab, stored only in memory, and synchronizes on reconnect using revision checks. Closing/reloading loses unsynced changes. No sensitive ledger data is persisted locally.
- Excel-compatible SpreadsheetML (.xml), CSV, and print-to-PDF reports; transaction types and currencies retained. Plans track progress separately, not actual transfers. Recurring detection is a suggestion, not automatic posting or background notifications.

## Validation
Node 24: npm ci && npm test && npm run build. Tests cover isolated database access policies, recovery, legacy dates/currencies/shortcuts, income/transfer totals, validation, exports and DOM interactions. Real bank API access, passkeys, Claude billing and iPhone automation require configured services.
