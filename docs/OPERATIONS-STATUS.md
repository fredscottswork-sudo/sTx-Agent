# Runtime diagnosis and public website

## Actual saved state inspected

The connected development database showed two enabled OpenRouter provider records, each with an encrypted key saved. No key was decrypted or printed for this diagnosis. Both stored betPawa UG connections were enabled browser profiles with `status=waiting-worker`, no worker lease and no last-seen timestamp. Observations: 0. Verified rounds: 0. Enabled trained models: 0. Agent runs: 0.

This explains why saving settings produced no live results. It does **not** indicate that a saved OpenRouter key failed, nor establish that its current provider authentication is valid. The authenticated key-check button now calls OpenRouter `/auth/key` rather than the public `/models` catalog and reserves a tenant-bound request quota first. Real key checks are user-initiated; no paid completions are made by the check.

## Changes

- Setup and Live view show a single connection-status panel separating saved AI credentials, game URL, actual worker heartbeat, missing game integration and received/verified counts.
- Missing keys and unavailable key metadata are separate states. A stored key is labeled SAVED, not a working game connection.
- Saving/selecting a game link now persists its operator as the current source. Existing saved sources can be selected without creating another connection. Multiple operators have an explicit game-source selector.
- betPawa's supplied browser profiles remain explicitly NOT IMPLEMENTED for actual authenticated iframe/protocol capture, even if a worker lease exists. Starting a generic worker alone does not complete that integration.
- Vercel's existing domain is `stx-aviator-engine.vercel.app`. Public Supabase environment variables and the existing server-only service credential have been extended to production without decrypting/replacing their values; private login creation is enabled there. No project or paid host was purchased.
- The production web deployment is made explicitly from the current Arena branch. This does not merge the PR, change branches or move the Git production-branch setting.

## Still not delivered

No always-on collector host is connected/provisioned. Vercel serves this web application; it does not deploy `aviator/worker/index.ts` as a durable browser collector. The connected Vercel/Supabase tools do not provide a dedicated persistent Chromium host. No unsupported endless function/cron loop was substituted.

No authorized live betPawa iframe/round protocol or authenticated collection recipe has been implemented. No real source rounds or independent forecast-validation data have appeared. Consequently this is **not** an operational live betPawa predictor. A short working website URL must not be reported as evidence of live collection or predictive accuracy. Hosted collection plus the authorized game integration remain required.

## Checks

162 unit tests, 64 desktop/mobile browser checks, TypeScript, ESLint and production build passed locally. Existing browser checks cover guests and fixture flows, not a successful real betPawa round stream or private user session. The key-check path is covered as an authenticated request specification, not a live provider success claim. Deployment/remote checks are recorded in the PR comment after execution.

## Follow-up: research, local data path and freshness fixes

See [the primary-source investigation](operator-discovery/RESEARCH-2026-12-15.md).
The public Uganda game listing is corroborated; its live iframe/protocol is not.
`/review` now provides a local completed-round JSON analysis path without a key,
worker or upload. It does not add trusted training data, enable a model or replace
continuous collection. Cached model forecasts now expire on the browser, require
live receipt, and fall back to baseline after feed loss. API model/round evidence
rejects missing, malformed, stale and excessively future timestamps.

Follow-up local validation: 171 unit tests and 68 desktop/mobile browser checks
passed, together with typecheck, lint and production build. The new review checks
use explicitly synthetic fixtures; they are not operator round captures.

## No-AI public source: configured and actual table loaded

See [the keyless lab implementation and receipt](KEYLESS-TEST-LAB.md).
`/lab` now independently loads Stake Engine's pinned Paperclip Balance v5 VERYLOW
published distribution, validates all 11,501 table events against the catalogue,
shows ten payout-threshold probabilities and scores 1,000 public-example-seed
nonces. A production server render returned the complete report, table SHA-256
and zero AI / zero live rounds. GitHub's opt-in real-source check also succeeded
(run 49785472007). This replaces no operator connection and is not an Aviator
round feed, live calibration result or demonstrated improvement.

The lab needs no AI, game-data key, account, database or durable collector. AI
agents remain separate optional tools. Initial source checks failed before a
successful response; failures remain visible and return no fabricated fallback.
Current local validation: 182 unit tests; 72 desktop/mobile browser tests; lint,
typecheck and production build. Browser tests mock the contract; real provider
receipt is recorded separately, rather than inferred from those tests.
