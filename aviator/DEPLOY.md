# Deployment and rollback

## Current resources (2026-12-15)

- Repository: `fredscottswork-sudo/sTx-Agent` (existing public repository retained).
- Working branch: `arena/dda7d30b-stx-agent`; PR #4 targets main.
- Vercel: `stx-aviator-engine`, root directory `aviator`, Next.js preset,
  `npm ci`, `npm run build`, no output directory override.
- Supabase development: `plkxbsnihfhvwujzgryi`, eu-west-2.
- SQL migrations 001–008 applied to development. Every public table has RLS.
- `ingest` Edge Function uses a custom bearer secret (`verify_jwt=false` deliberately;
  the function rejects requests without the exact secret).
- `aviator-live-ingest` is registered with pg_cron at **2 seconds**. SQL gates the
  HTTP invocation on an active, unexpired session and enabled operator, so idle
  tenants do not burn Edge invocation quota.
- A separate production project was rejected by Supabase's two-active-free-project
  account limit. No unrelated project was paused, deleted, repurposed or upgraded.
- Main is not merged, no production release is promoted, and v1.0.0 is not tagged.

## Environment

Copy `.env.example`; never commit `.env.local`.

| Name | Location | Use |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL | Vercel / local | Project URL; separate dev and prod |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Vercel / local | Publishable key; RLS enforced |
| SUPABASE_SERVICE_ROLE_KEY | Vercel server only | Provider probes, bounded agent runs, maintenance |
| CRON_SECRET | Vercel server only | Maintenance bearer authorization |
| INGEST_SECRET | Supabase Edge secrets | Live worker bearer authorization |
| OPERATOR_ALLOWED_HOSTS | Supabase Edge secrets | Comma-separated exact authorized HTTPS feed hostnames |
| PROVIDER_ALLOWED_HOSTS | Vercel server only | Exact hosts for compatible provider URLs |
| APP_ORIGIN | Vercel / local optional | Canonical origin for a reverse proxy |
| NEXT_PUBLIC_SENTRY_DSN | Vercel | Optional error monitoring; no default PII |
| NEXT_PUBLIC_POSTHOG_KEY | Vercel | Optional page funnel events; no session recordings |
| NEXT_PUBLIC_POSTHOG_HOST | Vercel | Analytics endpoint |

Development public env and server credential are configured in the Vercel preview
scope. No production env points to development. Provider API keys are entered only
in `/keys`; they are encrypted with pgsodium, unreadable to authenticated clients,
and bound to tenant + provider as associated data. Rotation creates a new key ID.
Retired pgsodium wrapping keys are retained to avoid destroying recoverability.

Configure Supabase Auth Site URL and redirect allowlist for the real deployment
origin and approved previews. Default email confirmation remains enabled.

## Database

Migration filenames retain the actual timestamp versions recorded in development,
followed by the sequential 001–008 identifiers. This avoids CLI history drift.
Apply migrations to a fresh dev project first using the SQL editor or linked CLI:

```sh
supabase link --project-ref YOUR_DEV_REF
supabase db push
```

The Supabase CLI reads `supabase/migrations` from this application directory.
Enable pgcrypto, pgsodium, pg_cron, pg_net. Before 004, securely provision Vault
entries named `aviator_ingest_url` and `aviator_ingest_secret`; the latter must match
the Edge secret. Migration SQL intentionally contains no secret values.

Run `supabase/tests/isolation.sql` transactionally against dev. It asserts tenant
isolation, no client key reads/decrypts, pgsodium roundtrip, exact SQL verification,
dedupe, immutability, mismatch quarantine and audit alerts, then rolls everything back.
No test rounds count toward coverage.

## WASM

```sh
cargo test --manifest-path crates/verifier/Cargo.toml
wasm-pack build crates/verifier --target web --out-dir "$PWD/public/wasm"
npm test
```

The build was produced by GitHub Actions and committed on the active Arena branch.
The Edge function uses a typed ABI bridge for this exact binary and checks its
SHA-256 before instantiation. The artifact is pinned to commit
`08ef059db3cb238c0a85967e3ee5a793d2e4a5e9`, SHA-256
`a18e3faf47d8b5978558cf1c2a8bd08645e9f9bf186a483edf853b5b90989a68`.

The Edge loader fetches the immutable public artifact through the GitHub Contents
API once per warm worker. Failure or integrity mismatch **halts ingestion**. For
production, vendor the artifact into the Edge deployment or private project Storage
to remove GitHub availability/rate limits. If replacing the artifact, update the ABI,
pin and integrity digest together and run cross-runtime tests first.

`ingest_round_checked` independently compares WASM output against exact SQL before
appending. Precision disagreement, including an unrepresentable extreme-tail cent,
fails closed rather than accepting a mismatched value.

## Ingestion

Deploy `supabase/functions/ingest/index.ts`. Supply authorized normalized REST feeds
matching `/operators`' contract; no operator URLs are invented. Enable the operator
and start an expiring session in `/settings`. Ambiguous floor rounds cannot select
a formula variant. Unresolved variants stop until a non-ambiguous vector arrives.

REST feed payload: up to 100 fully revealed rounds, max 1 MiB, 1.2-second upstream
timeout. Every round goes through WASM then SQL; mismatches remain quarantined and
appear in `audit_log`. Duplicates return null without overwriting the ledger.
Current worker performs per-round RPCs; use small incremental batches. High-throughput
backfill needs a batched importer/lease strategy before production scale.

The URL-only wizard now creates managed connections without requiring users to
format normalized feeds or edit host allowlists. It supports recognized public
interfaces, not arbitrary login-protected casino integrations.

`worker/index.ts` implements persistent native WebSocket, DNS-pinned REST (1500ms),
and isolated browser collection, with leases, backoff, checkpoints and separate
observations. It still needs an **always-on host**; it is not deployed by Vercel.
See [worker deployment/runbook](worker/README.md). The legacy Edge cron remains
2000ms/session-gated and does not host Chromium or durable sockets.

## Offline evaluation

Python is offline only. `modelling/pipeline.py` exports one tenant/operator at a fixed
cutoff, recomputes seed evidence, refuses under 25k training + 5k OOS, evaluates
chronological folds and mandatory baselines, runs 10k Monte Carlo sessions per
configuration, stores a private report and persists status + git SHA to `backtests`.
It never enables a model from its reused evaluation folds. Advanced ridge-logistic
and gradient-boosted-stump candidates require 40k total verified rounds: >=25k
fitting, 5k calibration, 5k selection and 5k final untouched holdout. Monotonic
calibrated artifacts can activate only after the conservative final Brier gate.
Publication checks the worker's lease atomically in SQL.

The Backtest screen now queues jobs directly through `queue_backtest`; the persistent
worker handles setup automatically for users. This is an alternative to the GitHub
workflow below, not a bypass of the GitHub Environment permission restriction.

Workflow: `Aviator offline backtest`, inputs tenant/operator UUID. It expects a GitHub
Environment `aviator-dev` with secrets `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY`, restricted to this branch. The connected GitHub
integration returned **403 Resource not accessible by integration** when creating
that environment; it was not bypassed by putting credentials in repository files or
an unrestricted secret scope. Environment provisioning is still required.

## Vercel, cron and observability

Preview deployments build from the current feature branch. Production builds from
main only after acceptance and CI pass. `vercel.json` schedules maintenance daily
at 02:00 UTC, not live ingestion. It expires sessions and disables seven-day-stale
models. Model evaluation runs in the separate Python worker (or the offline workflow);
automatic scheduled retraining is not deployed. The UI can enqueue evaluations
without a manual workflow dispatch once the persistent worker is hosted. Vercel cron runs on production, so it is not registered as a live
production job yet.

`GET /api/health` requires user authentication and reports tenant-scoped ingestion
lag, mismatch rate, verified count and model staleness. Cron endpoints require their
server bearer secret. Logs are structured JSON and omit credentials and raw seeds.
Sentry/PostHog hooks load only when their environment is configured; no DSN or
analytics project has been invented. Mismatch alerts currently mean audit/UI alerts,
not configured email/SMS delivery.

## Release gates / rollback

1. Provision separate prod capacity and apply the same tested migrations.
2. Supply authorized feeds and real seed evidence; complete verified coverage and
   holdout evaluation. Configure and successfully probe three real providers.
3. Provision offline workflow credentials via an authorized GitHub Environment.
4. Run Playwright against the actual preview using an approved Vercel protection
   bypass if needed. Local tests alone are not deployed-preview validation.
5. Resolve only this application's CI failures. Several unrelated Vercel projects
   attached to this repository report failures; their settings have not been changed.
6. Merge PR #4 only after release gates; deploy main, validate origin/DNS, tag v1.0.0.

For incident containment, stop sessions / pause operators, then
`select cron.unschedule('aviator-live-ingest');`. Promote the previous known-good
Vercel deployment. Do not edit verified rounds. Restore corrupted data from a tested
backup, not from provider model outputs. SQL rollbacks are under `supabase/rollbacks`
and run in descending order (008 to 001). Export required records first: core rollback
is destructive. Shared extensions and wrapping keys intentionally survive rollback.

## Connection/model expansion validation — 2026-12-15

- Migrations 009 (connection telemetry, vault, leases, queue) and 010 (atomic
  model publication) applied to development. Transactional dev tests passed:
  cross-tenant denial, encrypted secret roundtrip, denied client key read,
  30k per-operator coverage gate, exclusive collector leases, immutable/deduped
  observations, stale publisher rejection and fail-closed uncertainty gate.
- New local checks: 74 Vitest, 38 desktop/mobile Playwright, 11 Python tests,
  lint/typecheck/build, production dependency audit (zero vulnerabilities).
- Persistent worker host **not provisioned**. Docker build **not executed**
  (no Docker daemon in Arena). No real feed, model, or real-data backtest added.
- Previous Lighthouse 99/100 predates this expansion; do not treat it as a
  fresh measurement of the changed UI or deployed preview.

Browser collector integration also passed in real Chromium against isolated
HTML/JSON/DOM fixtures, including denied POST/private-address egress. This is
software validation, not live operator acceptance.

Connection/model application revision `7a88566` passed full CI: [run 49632030364](https://github.com/fredscottswork-sudo/sTx-Agent/actions/runs/49632030364).
Its Vercel preview is READY: https://stx-aviator-engine-dek2ldjri-fredscottswork-1879s-projects.vercel.app/operators
(`dpl_ED3B2owHmvRpy5N6Tze9Jmp1LhVQ`). Subsequent onboarding changes are visual spacing only.
