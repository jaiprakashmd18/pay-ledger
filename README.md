# Tap Ledger

Vercel frontend and functions with Supabase email authentication and private PostgreSQL ledgers. Each user gets one ledger. The existing ChatGPT Sites deployment remains separate. No prior records are automatically copied.

## Provisioning

1. Create a dedicated Supabase project. Apply supabase/migrations/202612180001_ledgers.sql once. Keep email confirmation enabled and set the Auth site URL and allowed redirect URLs to the actual deployment origins.
2. In Vercel set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (sb_publishable_ prefix) for the intended environments. Never assign a privileged key. Optional GEMINI_API_KEY and GEMINI_MODEL enable manual merchant classification. The key stays on the server. Use a restricted key and set a quota before enabling.
3. Build with npm ci and npm run build. The root vercel.json serves dist and api. Redeploy after changing configuration. Test two email accounts, sign out between them and verify that only each account’s own records appear.
4. Open Apple Pay setup on the deployed domain and use the new templates for BOG and TBC. A Shortcut opens the confirmation form. Confirm to save. The app defaults to GEL. Users can select USD, EUR or GBP. Currency totals and monthly limits are independent, with no automatic conversion. The app does not verify bank approval. Tracking begins on 18 December 2026 in Tbilisi. Only the sample button opens test mode.

## Validation

With Node 24 run npm test for isolated in-memory PostgreSQL policy tests, date and currency validation, simulated UI tests, recovery and server configuration checks. These tests simulate Supabase auth.uid(). Real email delivery, hosted login and iPhone automations require configured services.
