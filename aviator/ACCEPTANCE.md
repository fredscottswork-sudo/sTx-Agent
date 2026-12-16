# Acceptance ledger — development preview

No generated dataset, synthetic provider key, or unrun backtest is counted as live
acceptance evidence. Date: 2026-12-15.

| Requirement | Evidence / state |
|---|---|
| Exact verifier | TS vector tests, 6 Rust tests in Actions; committed real WASM; 400 independent seed/variant comparisons and 200 Edge-ABI comparisons |
| 16.53x prefix and 1.00x floor | Passing tests; maximum 52-bit prefix also tested |
| Tenant isolation | All public tables RLS; transactional live dev SQL assertions passed |
| Key vault | pgsodium installed; encryption/decryption + masked read + denied client read tested transactionally |
| Live loop | Edge function deployed; pg_cron registered every 2 seconds; no authorized operator feed supplied |
| 25,000 verified rounds | **0**; no operator source or full seed dataset supplied |
| URL-only onboarding | Automatic supported-interface discovery, encrypted optional Bearer key, real REST/WSS/browser worker code; always-on host **not provisioned**, no real site connected |
| Seven routes | Implemented; guest/navigation/WASM/mobile tests; real empty database, not sample data |
| Full backtest | One-click leased queue + Python worker implemented; **not run on real rounds**; persistent host not provisioned; optional GitHub Environment remains permission-blocked |
| Three providers configured | **0**; no external provider credentials supplied; registry, encrypted storage, native call adapters, probes, routing and caps implemented |
| Tier 1 | Commitment/chain/reuse analyzer and deterministic curve function; no attested pre-round collection deployed |
| Tier 2 | Compiled integer/timestamp-seconds search across up to 4 Web Workers; recovery persists with untrusted user provenance; no general PRNG-state recovery |
| Tier 3 | Known-prefix baseline; no manufactured seat advantage |
| Tier 4 | Disabled pending real evidence; ridge logistic + logistic boosted stumps, Platt calibration, independent 5k calibration/selection/final periods, private artifact inference and uncertainty gate implemented; **no validated real model** |
| Staking | Full-curve contracts, net EV, flat/fraction/quarter Kelly, risk caps and explicit SKIP; no operator wager execution |
| Production / DNS | **BLOCKED**: Supabase active-free-project limit; no approved custom domain supplied; Vercel preview ready |
| Migrations | 001–010 applied to dev; production not provisioned |
| Observability | Tenant health, JSON logs, audit/UI alerts, Sentry/PostHog hooks; external monitoring credentials not configured |
| CI | First complete web/Rust/modelling runs green; final head checks linked on PR #4 |
| TypeScript / any | Typecheck passes; no-explicit-any enforced across application source |
| Dependency audit | Zero vulnerabilities after transitive security overrides at last audit |
| Lighthouse | Prior local production dashboard (before connection/model expansion): performance **99**, accessibility **100**; not a measurement of the deployed protected preview |
| Release | Feature branch committed/pushed, PR open; no main merge, production promotion, or v1.0.0 tag |

## Deliberate fail-closed boundaries

- Missing/ambiguous seeds do not become verified rounds.
- WASM/SQL disagreement prevents a verified insert.
- Missing evidence, dataset coverage or calibration prevents model activation.
- A known client seed or forward hash-chain pattern does not establish a full future hash input.
- Baseline or unproven curves emit SKIP, even if an empirical sample looks favorable.
- Provider requests reserve caps before dispatch, persist checkpoints, stop on budget
  exhaustion and do not reclaim possibly billed failed requests. Dollar accounting
  uses configured rates; hidden vendor charges require provider-side billing limits.
- No paid plan upgrade, unrelated-project deletion, credential invention or visibility
  change was used to bypass a platform restriction.

The deployed WASM-gated Edge worker returned 30/30 HTTP 200 idle responses in the
one-minute operational check after replacing a failed remote-module import with the
integrity-checked typed ABI loader. No real rounds were inserted by that check.

Validation on commit `eb231e2`: **30 Vitest tests**, **36 Playwright cases** across
desktop/mobile (including all-route serious/critical axe checks and browser WASM),
**7 Python tests**, and the Rust job passed in
[Actions run 49578299789](https://github.com/fredscottswork-sudo/sTx-Agent/actions/runs/49578299789).
Local production build and TypeScript/lint also pass. The subsequent migration 008
only adds SQL-side active-session gating to avoid idle Edge invocations.

Expansion local validation: **74 Vitest**, **38 Playwright**, **11 Python** tests;
production build, lint, typecheck and dependency audit pass. SQL 009/010 live dev
isolation/publication checks passed transactionally with every fixture rolled back.
Transport unit tests use isolated mocks; they do **not** claim a live casino,
real production browser collection or deployed always-on worker. Synthetic model
fixtures check chronology/parity only and never enter a live database or model registry.

Browser collector integration also passed in real Chromium against isolated
HTML/JSON/DOM fixtures, including denied POST/private-address egress. This is
software validation, not live operator acceptance.

Connection/model application revision `7a88566` passed full CI: [run 49632030364](https://github.com/fredscottswork-sudo/sTx-Agent/actions/runs/49632030364).
Its Vercel preview is READY: https://stx-aviator-engine-dek2ldjri-fredscottswork-1879s-projects.vercel.app/operators
(`dpl_ED3B2owHmvRpy5N6Tze9Jmp1LhVQ`). Subsequent onboarding changes are visual spacing only.
