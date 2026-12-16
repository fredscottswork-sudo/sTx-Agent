# Local authorized browser companion: shipped scope and remaining blocker

## User-facing delivery

- `/companion`: public setup page and downloadable desktop source ZIP.
- `aviator/public/downloads/aviator-local-companion.zip`: small, explicitly
  allowlisted source package, pinned lockfile, Windows and macOS/Linux launchers.
- `cd aviator && npm run companion`: developer entry point; no `.env` loading.
- `npm run companion:package`: regenerate deterministic download; CI checks it
  with `python3 scripts/package-companion.py --check`.
- Full computer steps and boundaries are in
  `aviator/companion-distribution/README.md`, included in the download.

## Readiness — do not overstate

The user's computer choice enables local normal-browser login, not advance
knowledge of crash outcomes. The actual betPawa/Spribe message protocol has NOT
been inspected in an authenticated live session. The generic field map is not
claimed to match that game. Do not mark the hosted readiness catalogue implemented
or remove its existing guards on account of this package.

This build implements collection boundaries and a pre-round paper lifecycle,
NOT the user's full working adaptive betPawa predictor. No ENTER path is enabled.
The 1.2x–below 5x reference band is fixed, provisional and theoretical; it is not
an inferred next-crash range. It is intentionally labelled on every display and
export. The original public probability lab remains unrelated to live Aviator.

## Separation from the hosted worker

The existing hosted collector's public-only restrictions, DNS pinning and
no-cookie policy are unchanged. This is a separate desktop program, loopback-only,
with normal isolated Chromium login state. It does not send casino sessions to
Supabase/Vercel/OpenRouter, and it never calls account-action APIs. Browser
navigation/game scripts still perform ordinary traffic required by the game;
'no writes' refers to the observer not initiating betting/account actions, not
to preventing the game itself from authenticating normally.

Normal Chromium sandbox is enabled. Inherited provider/database credentials are
not passed into Chromium's process environment. No persistent profile is saved by
the app. Browser temp files and local-computer compromise remain out of scope;
this is not a promise of forensic credential erasure.

## Protocol and timing contract

1. Open only a fixed clean official demo or betPawa Uganda launch URL.
2. Observe frame/socket origins without paths, query parameters or credentials.
3. Explicitly approve a recognized observed public origin and collection
   permission. Incoming text WebSocket messages only; no subscription guessing,
   outgoing interception, binary decoding, raw frame/HAR persistence or auth
   payload/DOM/account scraping.
4. A bounded user-editable map selects explicit event/round/time/close/result
   fields from JSON or a two-element Socket.IO event. Unknown events and running
   multiplier ticks do not become settled outcomes. Numeric/UUID round IDs only.
5. Before enabling paper ranges the user confirms the mapping against the game.
   This is not independent attestation. Source remains UNVERIFIED.
6. Freshness ±3 seconds, source-provided deadline 2–30 seconds ahead, no already
   seen/terminal round, no out-of-order/overlapping open event. Freeze once with
   local issuance and source close timestamps. Fixed reference band and complete
   ten-target theoretical survival curve are saved together.
7. Hide the actionable card 1 second before the mapped deadline; stop on socket
   close, Stop, browser close or clock rollback. No hard real-time guarantee is
   made for browser scheduling, clock accuracy or actual casino acceptance.
8. Score only the same round's subsequent explicit result after its deadline;
   exclude a phase boundary that contradicts that deadline. Track hits, width and
   ten-target Brier loss. No backfilling, random outcomes or placebo ENTER signal.
9. At most 1,000 paper records in RAM; manual sanitized download only. Reset on
   new capture/source. No training/import into the hosted verified model gate.

## Validation performed

- Unit tests: projections, privacy boundaries, HTTP origin/Host/body/control
  checks, source separation, timing/expiry/early phases, duplicates, ledger cap,
  outcome matching, width/loss and no live eligibility.
- Browser adapter unit tests use a mocked Playwright transport to check origin,
  generation and received-text filtering, sanitized launch environment, fixed
  sites and safe launch errors. These do not prove a real login works.
- Desktop/mobile browser harness uses a SYNTHETIC browser driver and timed JSON
  contract, checking consent, reference range display, matched scoring, export,
  accessibility and unsupported-feed labels.
- Extracted standalone ZIP: clean pinned npm install and Node module/server
  smoke check, without depending on the parent Next app or its credentials.
- No actual betPawa token/account/real-money round has been used. No actual live
  capture or predictive improvement is claimed by the synthetic tests.

## Remaining acceptance work

A permitted real-source mapping/protocol adapter must be established on the
user's computer, with explicit upcoming round and betting boundaries checked
against the game. If the provider exposes no such fields, keep WAIT and seek an
authorized official feed instead of inferring future-round IDs or fake deadlines.
Then measure capture latency/missing events, round identity and clock behavior,
collect a chronological source-verified dataset where possible, predeclare a
nontrivial range target/width and evaluate a candidate against fixed references
on held-out future rounds. Only real independent evidence could justify enabling
a validated model; historical access alone does not demonstrate an edge.
