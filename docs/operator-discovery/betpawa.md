# betPawa operator discovery — evidence ledger

Date: 2026-12-15 (UTC). Primary target requested by the user: betPawa.

**Status: IMPLEMENTATION SCAFFOLD + OFFLINE DIAGNOSTICS; NO LIVE RESEARCH FINDINGS.**
No betPawa/Spribe request, browser session, authenticated account, bet, screenshot,
XHR response or WebSocket frame was obtained in this task. No operator API is
confirmed. No real source rounds were collected. A supplied URL is not a captured
URL, and a unit-test fixture is not a discovery finding.

## Scope / environment

- Sandbox outbound access is restricted to GitHub/npm/PyPI hosts, not betPawa or
  Spribe. No alternate proxy, search-cache replay, or restriction bypass was used.
- No written operator security-testing authorization/scope was supplied. Targeted
  searches for unrevealed current/next-round secrets, hidden authenticated endpoint
  enumeration and live secret-recovery attempts were not performed.
- Passive public integration, isolated fixture development, ordinary access-error
  handling, and diagnostics on explicitly post-round, user-provided exports are
  the implemented scope. The helper does not request endpoints or recover secrets.
- The always-on browser/WS worker remains **not hosted**. Vercel deployment alone
  does not create persistent browser processes.

## A. Current/next-round server-seed exposure — first priority

| Question | Evidence / result |
|---|---|
| Server seed exposed before the current round ends? | **NOT TESTED / NOT ESTABLISHED** |
| Server seed exposed for the next round? | **NOT TESTED / NOT ESTABLISHED** |
| Live casino response bodies inspected? | **0** |
| Pre-round independently timestamped inputs collected? | **0** |
| Tier promotion or deterministic call authorized? | **No** |

No conclusion of either “leak exists” or “no leak exists” follows from this report.
The offline post-round diagnostic deliberately cannot answer A and always emits
`A.status = NOT_TESTED`, `deterministic = false`, and `activation = NONE`.

**Evidence correction:** finding a server-seed-like field would not by itself
establish a usable next-round prediction, much less automatically make an operator
“Tier 2.” Exact round binding, a matching prior commitment, all three finalized
client seeds, the exact formula, and independent pre-end capture provenance would
still be required. Tier 2 denotes validated weak-generator recovery in this
application, not merely the presence of a response field. SHA-256 commitments
alone are not reversible server seeds. No preimage/weak-seed search was executed.

## B. Per-round change, reuse and chain links — second priority

**Result: NO VERIFIED SOURCE DATA.** Sample size is zero; reuse/chain measurements
are **null/not measured**, not zero/no-chain findings.

Implemented offline checks, only after recomputing SHA-256, SHA-512 and Spribe's
integer-floor crash formula from complete, explicitly revealed inputs:

- count unique/repeated server-seed values;
- compare `SHA256(seed_N) == seed_(N+1)` and the reverse link;
- compare links only between strictly chronological rows with consecutive numeric
  round IDs; record unknown adjacency separately;
- break adjacency on quarantined or invalid-chronology rows;
- reject mixed demo/live/market exports and duplicate round identities;
- optionally compare the captured combined SHA-512 against recomputation.

The code does not infer that an export has complete coverage. A chain/reuse finding
would be descriptive; changing any unknown finalized client seed still changes the
hash input. Post-round timestamps supplied in a file are **not** independent
pre-round attestations.

## C. Length/alphabet/entropy anomalies — third priority

**Result: NO VERIFIED SOURCE DATA.** The claimed 40-character seed length is
user-supplied and unverified for these markets/builds.

Implemented aggregate length histogram, alphabet classes, distinct-character
count, constant-character counts, and empirical character-distribution entropy.
The report explicitly leaves **effective seed entropy unknown**. A fixed length
or hex alphabet is normal encoding evidence, not proof of a weak generator.
Non-40-character samples are deviations from the *supplied reference*, not proof
of weakness. No brute-force hypotheses are emitted or sent to the recovery kernel.
Raw seeds, client seeds, player names and credentials are excluded from reports.

## D. Rate limits / bot checks — fourth priority

**Result: NOT TESTED.** Requests sent: **0**. Observed 401/403/429/challenges: **none
observed because no traffic was obtained**, not a finding of unrestricted access.

Runtime policy now applies to ordinary REST/browser requests and WSS handshake
responses:

| Observed response | Action |
|---|---|
| HTTP 429 | Stop the attempt; minimum 60-second cooldown; respect longer valid `Retry-After` |
| HTTP 401/403 | Stop the attempt; minimum 30-minute cooldown; report access restriction |
| `Retry-After` seconds or HTTP date | Parse and bound to seven days; malformed/expired header uses the minimum |
| Other transport failure | Existing bounded exponential backoff with jitter |

The worker persists `blocked`/`retrying`, HTTP status in the sanitized health detail,
and `next_attempt_at`; the Operators panel displays the next eligible attempt.
A 403 is **not automatically labeled a bot check**. No concurrency ramp, stress
probe, CAPTCHA solving, stealth fingerprinting, IP rotation or login bypass exists.

## Captured URL + payload-shape inventory

**Empty: no traffic was captured.** The following are explicitly **not discovered
APIs** and were not requested: `/api/`, `/casino/api/`, `/game-history`,
`/bet-history`, `/round-history`, `/history`. They are user-suggested possibilities,
not evidence and not an implemented guessing/probing list.

When actual authorized captures are available, record sanitized origin + path,
transport/method/status, UTC capture time, market, demo/live label, frame/page
provenance and structural payload shape. Omit all query values, cookies, tokens,
Authorization headers, player names and raw authenticated bodies. A shape can
record field names/types; it is not proof that a seed belongs to a current/next round.
There is no raw “persist every payload” logger enabled in the application.

## Supplied domain / launch matrix — NOT independently verified

These are profile presets and navigation candidates only. Catalogue/provider
availability may differ by market; none is labeled confirmed.

| Dataset label | Supplied host | Supplied route | Evidence |
|---|---|---|---|
| betpawa-live-ng | www.betpawa.ng | /casino/game/3187; /aviator-crash-game | User-supplied; unverified |
| betpawa-live-ug | www.betpawa.ug | /casino/game/3187 | User-supplied; unverified |
| betpawa-live-zm | www.betpawa.co.zm | /aviator-crash-game | User-supplied; unverified |
| betpawa-live-sl | sl.betpawa.com | /casino/game/aviator | User-supplied; unverified |
| betpawa-live-mw | betpawa.mw | /casino (exact game route unknown) | User-supplied candidate host |
| betpawa-live-cg | cg.betpawa.com | /casino?gameId=aviator | User-supplied; unverified |
| betpawa-live-ke | www.betpawa.co.ke | /casino (catalogue/game route unknown) | User requested verification; pending |
| betpawa-live-gh | www.betpawa.com.gh | /casino (catalogue/game route unknown) | User requested verification; pending |
| betpawa-live-tz | www.betpawa.co.tz | /casino (catalogue/game route unknown) | User requested verification; pending |
| betpawa-demo | demo.spribe.io | /launch/aviator?currency=USD&lang=EN | User-supplied; not opened |

Also supplied, not verified here: no official public API, SPA-only rendering, SPRIBE build, 97% RTP, server-first formula,
game ID 3187, two concurrent bets, NG minimum stake ₦1 and maximum win ₦170,000,000.
These values are not configured as verified operator facts or wager-execution
limits. No wagers are placed by this integration. The formula verifier supports
standard Spribe, but the operator variant still needs real seed evidence/calibration.

## Adapter implementation and remaining blockers

One strict-host, market-parameterized profile module:
`aviator/src/lib/operators/betpawa.ts`. It supplies the presets, demo/live dataset
labels, public-browser plan and **Tier 3: informational only**. Lookalike domains,
credentials in URLs and unsupported launch paths are not accepted as profiles.
Public SPA profiles skip static endpoint guessing; no JSON feed is fabricated.
Explicit direct API URLs still use the generic safe connector.

### Demo/live isolation

The request's literal `operator_id = 'betpawa-demo'` is incompatible with the
existing UUID foreign keys. The demo is instead named **betpawa-demo**, receives
its own real operator UUID, and is visibly tagged with that dataset label. Each
live connection/market also receives a distinct UUID. Forecasts, dashboard counts/integrity, ledger exports, engine coverage and
backtest history/results are scoped to the selected operator UUID; tenant-wide
counts are not displayed as that market’s live metrics. Offline exports must declare exactly one dataset;
mixed exports fail closed. There is no cross-market or demo→live merge/backfill.
Demo provenance and fairness quality have **not** been independently verified;
demo multipliers alone cannot count toward verified training or live acceptance.

### Anonymous DOM fallback

`anonymous-history.ts` implements a bounded MutationObserver on an **explicitly
configured settled-history container**, plus timestamp/value identity derivation.
It ignores player names. It never observes a guessed global multiplier selector.
Only full source date/time + timezone and a finite multiplier are accepted;
time-only/missing timestamps are rejected, not replaced by receipt time.

Identity is `dom:SHA256(normalized_source_timestamp + NUL + normalized_value)`.
This is low-assurance observation identity, not a source round number. Two real
rounds sharing the same timestamp and multiplier can collide, so these records
are always **UNVERIFIED** and never enter the training ledger. Values that merely
look like hashes/seeds in DOM content do not change that classification.

**No live betPawa history selectors have been captured.** The profile's history
recipe is deliberately `null`; only isolated test fixtures configure selectors.
Iframe/CDN dependencies remain subject to existing public-network/same-site
controls. This scaffold does not claim to render the real embedded Spribe game.

### Authenticated fairness / browser state / commitment capture

| Requested capability | Actual state |
|---|---|
| Persistent logged-in Playwright profile per tenant | **Not implemented/configured**; current worker uses isolated ephemeral contexts |
| Encrypted login credentials / Playwright storageState | **Not implemented**; existing pgsodium Bearer-key vault is not a browser-session vault |
| My Bet History → green-shield fairness harvesting | **Not implemented or accessed**; no account/bet/session supplied |
| 200ms commitment DOM read / OCR / Tesseract | **Not implemented or measured**; no selectors/screenshots/capture provenance available |
| Combined SHA-512 recomputation for supplied settled exports | **Implemented offline** |
| Live round synchronization / 1–4s commitment rollover claim | **Unverified** |

Do not enter casino login passwords or a storageState JSON in the API-key field.
No persistent profile directories, browser tokens, screenshots, HARs or credentials
are committed. The public browser collector intentionally does not load credentials,
forward session cookies, issue betting writes, or solve access challenges.

## Runnable post-round diagnostic

From `aviator` (no database/network credentials required):

```sh
npm run operator:diagnose -- /secure/settled-export.json /secure/new-report.json
```

The output must be a new filename; mode 0600 is requested. The input is bounded
at 16 MiB / 10,000 rounds. Keep the input/report private, outside Git. Schema:

- top level: `dataset` and `rounds`;
- each round: matching `dataset`, `round_no`, `round_ts`, numeric `crash`, 64-hex
  `commitment`, revealed `server_seed`, exactly three `client_seeds`;
- `ended_at`, `revealed_at`, `captured_at`: full ISO timestamps with timezone,
  satisfying round timestamp ≤ end ≤ reveal ≤ capture;
- optional `combined_sha512`: 128 hex characters, independently recomputed.

Revealed-seed examples are intentionally not presented as real betPawa payloads.
The CLI does not ingest into the application, enable models, request URLs, or
perform a current/next-round exposure scan.

## Software validation (not operator findings)

- Market/demo matching, no guessed API requests, strict dataset partitioning.
- Timestamp/value anonymous IDs, rejection of time-only chips, always-unverified status.
- Post-round SHA-256/SHA-512/crash recomputation, reuse/forward/reverse links,
  hash mismatch quarantine and early-reveal chronology rejection.
- REST/browser/WSS access cooldowns and `Retry-After` handling.
- Real Chromium fixture test of MutationObserver scope/deduplication; no live site.
- Tests use synthetic local fixtures only; none count toward operator acceptance.

**Next evidence required:** an authorized post-round export for B/C, and a hosted
worker with network access for ordinary permitted public/demo integration. Live
security testing requires explicit operator authorization/scope. Authenticated
fairness/session capture needs a separately reviewed, tenant-isolated session
workflow; do not send credentials or session tokens in chat.

Local checks for this change: **99 Vitest tests**, **44 desktop/mobile Playwright
cases**, **11 Python tests**, strict TypeScript/lint and production build passed;
production dependency audit found zero vulnerabilities. Browser/network fixtures
are isolated test doubles, not betPawa traffic. No database migration was needed.
