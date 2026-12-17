# Tap Ledger

Invite-only GEL spending tracker for Apple Pay. Open the deployed Site and use Apple Pay setup for per-card instructions. Each member signs in with their own account.

Requires ChatGPT Sites authenticated dispatch and the DB binding. Never expose the Worker directly or trust client-supplied identity headers. Static hosting alone cannot run the account API. Run node test.mjs with Node 24 to exercise ownership and revision checks. Build with bash scripts/build.sh and node scripts/validate-artifact.mjs. The SQL migration is under drizzle/.
