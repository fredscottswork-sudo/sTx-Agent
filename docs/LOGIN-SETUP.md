# Simplified login and live view

## Delivered

- `/` opens `/test`; primary navigation is **Live view** and **Setup**. Existing research tools remain in a collapsed Advanced section.
- `/setup` provides email/password login, signup, fresh confirmation, password reset, automatic own-workspace creation, game URL onboarding, and optional OpenRouter key entry.
- Signup/resend/reset explicitly target `/auth/callback`. The server exchanges the PKCE code, supports `sb_flow_id`, verifies the user, and allows only local setup/test/password destinations. Failure redirects never include provider error details, tokens or codes.
- Email confirmation remains enabled. No shared login, hardcoded password, autoconfirm bypass, or service-role credential was added.
- OpenRouter setup checks `/auth/key`, selects a catalog-advertised free text model, then atomically writes provider metadata and encrypted key via migration 011. No completion call or paid model is invoked. Quick setup does **not** configure six AI roles or claim an AI prediction edge.
- OpenRouter setup request bodies are stream-bounded. Membership/rate limits precede credentialed network calls. Redirects are disabled on provider requests, errors do not echo keys, and encryption uses the existing tenant-bound vault.
- Published multipliers are displayed separately from next-round probabilities. No received results means an empty view, not fixture values. Baselines are labeled BASELINE ONLY; actual next crash remains unknown.

## Hosted configuration applied

Supabase project `plkxbsnihfhvwujzgryi` previously had `site_url=http://localhost:3000` and no redirect allowlist. Site URL now targets the existing Vercel branch alias; its exact origin and this project's preview origins are allowed. Existing emails may retain the old target or be expired: request a **fresh** confirmation from the deployed Setup screen and open it in the same browser.

Migration `20261215204402_aviator_011_quick_setup.sql` is applied. `supabase/tests/quick_setup.sql` passed remotely in a rolled-back transaction: own workspace idempotence, provider upsert, masked encrypted key rotation/decryption, free-only gate, tenant isolation, no anonymous setup or authenticated key decryption. Test keys were synthetic and not retained.

## Validation and remaining prerequisites

- Local: 119 Vitest tests; typecheck, lint and production build passed. 58 Playwright desktop/mobile checks passed (including simple screens, expired callback and accessibility). Successful inbox delivery/login has **not** been tested with the user's email.
- Default Supabase mail delivery is still in use (no custom SMTP configured; observed default email send limit: two per hour). Restricted-recipient or rate-limit failures need email-service setup, not disabled verification. UI explains known delivery/rate-limit errors.
- No new real account, password, confirmation email, OpenRouter key or exact game URL was supplied/created during this change. The user must identify the account email; passwords and API keys belong only in secure UI fields.
- No always-on collector is hosted. A saved game URL is not evidence of a working feed; authenticated betPawa sessions and real fairness extraction remain unimplemented. UI shows WAITING FOR WORKER / NO VALIDATED SIGNAL rather than pretending setup is complete.
- No live provider request, mailbox round trip, real odds feed, model promotion or betting action was performed. Model scores, edge and the next actual multiplier are not invented.
