# Configured no-AI public probability lab

## Choice and scope

`/lab` uses Stake Engine's official, public, unauthenticated fairness API:
https://stake-engine.com/fair/api

Configured source: Paperclip / Balance / math version 5 / VERYLOW. This fixed
example is explicitly documented by the provider. It is a stateless payout game,
not Aviator and not the existing betPawa operator. No existing connection,
provider, tenant ledger or model is changed. Current play availability of this
pinned math version is not asserted.

This choice avoids both a third-party data subscription and the need to obtain
an integration key before testing. AI is not in the load, probability or scoring
path. No account, casino login, deposit or continuous browser host is required.
The existing AI agents remain optional separate tools; this lab calls none.

## What runs

1. GET `/api/public-lab` fetches the public catalogue and selects only the pinned
   publisher/game/version/mode. No user-supplied URL or key is accepted.
2. It downloads the complete outcome table and checks the catalogue's exact
   event count, safe-integer weights/payouts, sequential event IDs, contiguous
   ranges from zero, nonnegative widths and exact final weight range. Zero-weight
   events are valid. A missing or changed table fails closed.
3. For every target in {1.05,1.1,1.2,1.5,2,3,5,10,25,100}, it calculates the chance
   of payout >= target from the table. This is **not** cashout/crash survival.
   The calculation includes exact integer modulo preimage counts for a uniform
   128-bit HMAC prefix rather than assuming perfectly uniform residues.
4. It replays nonces 1–1000 using only the seed pair printed in the official API
   documentation. The documented algorithm is HMAC-SHA256(serverSeed,
   clientSeed + ':' + nonce), first 16 bytes as big-endian uint128, modulo the
   table's total weight, then the event whose half-open range contains the roll.
   This is separate from both existing SPRIBE and Studio verifiers.
5. Fixed published probabilities are scored against this public-example replay
   using Brier loss and displayed alongside replay frequencies. The expected
   Bernoulli Brier is p*(1-p). These are not live/OOS model validation results.

The response carries source retrieval time, table SHA-256, complete event count,
published mode RTP and explicit `liveRounds:0`, `aiRequired:false`, tier 0,
BASELINE, SKIP, cashout null and stake_fraction 0. Expected payout multiplier is
not represented as mode-cost-normalized ROI. No positive-edge claim is enabled.

## Boundaries and operations

- Catalogue <=32 MiB; table <=3 MiB and <=20,000 events; catalogue <=20,000 games.
  Unsupported/oversized modes are rejected, not silently truncated.
- DNS-pinned public-only HTTPS transport; fixed hosts/paths; no credentialed
  requests, writes, guessed subscriptions, account data or source authentication.
- 20s catalogue / 15s table timeouts; 60s function budget; single-flight load per
  process; valid snapshot cached one hour; public CDN s-maxage one hour.
- Errors are no-store and do not return stale tables or fixture probabilities.
  Failure cooldown and upstream access/Retry-After handling bound retries.
- Browser hides predictions from snapshots older than two hours or excessively
  future-dated. Reload may return the same one-hour cached snapshot.
- Lab page/API bypass session-refresh middleware because neither needs a user.
  Existing authenticated routes retain their existing authentication/RLS.
- No database migration, provider key, new service-role access, paid resource or
  external durable worker is involved. Source data is fetched at runtime, not
  checked into the repository.

## What this does NOT complete

No real player or shared crash rounds are collected. No operator-specific
calibration improvement has been established. The example replay does not
activate an advanced model, fill the verified ledger or resolve betPawa's eight
untested vectors. Public/revealed seeds are retrospective data, not evidence of
pre-round availability. Live crash collection remains a distinct integration.

## Validation

182 unit tests, 72 desktop/mobile browser tests, typecheck, lint and production
build passed locally. The new browser tests mock the source contract explicitly;
provider-data acceptance is recorded separately below. CI includes Rust/WASM and
Python checks as well. See the PR deployment comment for actual remote status.


## Actual provider receipt

The production `/lab` server render returned the complete validated report (not
an intercepted browser fixture) after an initial unavailable response. The
successful deployed application revision was `89f27df`; production URL:
https://stx-aviator-engine.vercel.app/lab

- Pinned source: Paperclip Balance version 5 VERYLOW.
- Complete catalogue-matched table: **11,501 events**.
- Raw table SHA-256:
  `c2359aa9375b5cf4c9dd120457725e7f1a366ee0ef6301dcd774114f6d1efd50`.
- Published mode RTP: **0.96**; expected payout displayed **0.96000x**.
- Public example nonces: **1,000**, not observed player rounds.
- Example 2x forecast rounded **5.44%**; replay **56/1000**, Brier **0.05287**.
- AI calls **0**; observed live rounds **0**; SKIP, stake **0**.

The public-source job in GitHub run `49785472007` also succeeded using the
real loader, with no fixture injection. Earlier run `49785246680` failed the
source check; do not erase that failure or describe the upstream as continuously
available. Source failures still fail closed. The sandbox itself blocks outbound
TLS to this host, so its local real-source call returned ECONNRESET; local
browser success is the mocked contract test, not real network receipt.

To reproduce outside a network-restricted sandbox:
`cd aviator && npx tsx worker/check-public-lab.ts`.
The CI source check is opt-in: workflow_dispatch or a push commit message
containing `[public-source]`. Dispatch via this session's GitHub integration
returned 403 (workflow permission), so the authorized current-branch push path
was used. Normal unit/browser CI does not depend on external source availability.

Dependency audit: production dependencies returned zero known vulnerabilities;
full audit reported 2 critical and 1 moderate findings in the existing Vitest
3/tinypool/mocker development tooling. No Vitest dev server is exposed. A test
runner major upgrade is separate work and was not silently forced here.
