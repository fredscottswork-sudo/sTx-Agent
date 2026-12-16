# Persistent collector + model worker

This is a real long-lived Node process, **not** a Vercel function or an Edge cron.
The web application creates tenant-scoped connection and backtest jobs; this
worker claims leases, renews heartbeats, reconnects with bounded exponential
backoff and checkpoints real rounds. Multiple replicas cannot claim the same
active lease. Paused/expired leases stop their collectors.

## Deploy once (operator/admin only)

Use an always-on Docker host with outbound public HTTPS/WSS and Supabase access.
There is no persistent worker host provisioned by this repository's Vercel or
Supabase connections. Running `next build` does not deploy the worker.

From the repository root:

```sh
docker build --build-arg GIT_SHA="$(git rev-parse HEAD)" \
  -f aviator/worker/Dockerfile -t aviator-worker ./aviator
# Supply these through the host's private secret store, never commit a real env file:
# SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
# Configure host restart policy, >=2 CPUs, >=2 GB memory, /dev/shm >=256 MB.
docker run --restart unless-stopped --shm-size=256m \
  --env-file /secure/path/aviator-worker.env aviator-worker
```

The image includes Node 22, Chromium, Python and NumPy. No public ingress/ports
are required. Treat the service-role credential as administrative: run on a
private dedicated host; apply egress controls blocking private/reserved networks
as defense in depth. Chromium subprocesses inherit only PATH/HOME/TMPDIR/library
paths, not database keys. Do not mount sensitive host paths into the container.
The Docker image build has not been executed in Arena (no Docker daemon).

For local development in `aviator`, install Python requirements in a venv,
set `PYTHON_EXECUTABLE`, `CHROMIUM_EXECUTABLE_PATH`, and the database variables,
then `npm run worker`. The script optionally loads ignored `.env.local`.
`COLLECTOR_CONCURRENCY` defaults to 2 and is capped at 4 per worker; one modelling
job runs at a time. Graceful SIGTERM shuts down collectors and the model child.

## User flow after the worker is hosted

1. Sign in/create a workspace in Settings.
2. Operators → paste a public betting-site URL or direct feed endpoint → **Detect & connect**.
3. Optional API key is Bearer-only and encrypted with pgsodium. It is scoped to the
   direct endpoint, not a page's third-party scripts. Raw secrets are not returned.
4. Health is **waiting for worker** until leased; **live** requires recent real
   round messages. An idle transport is not a live feed. Pause/resume is inline.
5. Observations without full seeds are visibly unverified and cannot train a model.
6. Backtest → choose source → **Run backtest**. The worker handles export, verification,
   model fitting/calibration, evaluation, 10k ruin simulations and private artifacts.

## Supported interfaces and explicit limits

- REST: JSON records/arrays inside data, rounds, history, results, items, payload,
  result, message, games or events. Common round IDs/multiplier/timestamp aliases
  map automatically. Polling is 1500 ms. Response and traversal sizes are bounded.
- WebSocket: native WSS JSON and observable Socket.IO event envelopes. Ping/pong,
  payload bounds and supervised reconnect are implemented. The worker **does not
  invent proprietary subscription handshakes** or append guessed resume tokens.
- Browser: ordinary public same-site GET traffic, safe bridged WSS, or DOM elements
  carrying `data-round-id` plus `data-crash-point`, or an explicit
  `data-round-status="settled"` with `data-multiplier`. Running multiplier ticks
  never become settled outcomes. Later seed evidence can still verify an earlier
  observed round. Cookies, writes, downloads,
  popups, private addresses and cross-site dependencies are blocked. The browser
  has a dead network proxy; fulfilled requests use the DNS-pinned transport.
  This intentionally cannot render every CDN-dependent/operator-authenticated app.
- Discovery inspects only page-referenced same-site assets and relevant endpoints,
  capped at three scripts and four candidate endpoints. It never enumerates hidden
  API paths, extracts login credentials, circumvents CAPTCHA, or guarantees access
  to a casino's proprietary game iframe.
- Credentials in URLs/custom ports are rejected. Private/reserved DNS answers and
  cross-origin credential redirects are blocked. Every actual TLS/WSS connection
  uses validated **pinned** DNS answers, not only a preflight safety check.
- Round uniqueness is enforced in PostgreSQL across restarts. Unsupported/missing
  fields never become invented seeds/round IDs/timestamps. Unresolved formulas
  cannot enter verified training. Published multipliers are not future outcomes.

## Models and release gates

Ridge logistic regression and multi-output logistic gradient-boosted stumps use
13 strictly lagged log/rolling-survival features. Platt calibration uses a separate
5k period. Selection uses the next 5k; a final untouched 5k period is never used
for weight fitting, calibration or choosing a model. Training requires >=25k:
**40k total** for advanced evaluation (30k still supports baseline backtests).

The final comparison uses a Tier 0 posterior including all pre-final data. Live
activation requires the lower 95% block-loss improvement bound to exceed .001,
not merely a numerically better in-sample score. Monotonic survival projection is
identical in Python and TypeScript, covered by synthetic unit parity fixtures.
Frozen private artifacts are tenant/operator/variant/revision checked; stale
models (>7 days), stale verified inputs (>120 seconds), missing history and invalid
artifacts fall back to Tier 0. A fresh model assessment atomically replaces the
previous enabled model only while the publishing worker still owns its job lease.
No real operator model has yet passed these gates; test fixtures are not evidence.

## Checks / rollback

- `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:e2e`
- `python -m unittest discover -s modelling -p 'test_*.py' -v`
- `supabase/tests/connections_jobs.sql` runs transactional isolation/lease/vault/
  publication tests and rolls back every fixture; run only against a dev database.
- Roll back migration 010 **before** 009; stop workers first. Export any operational
  telemetry before dropping its tables. Raw verified round/seed ledgers are not
  dropped by these rollbacks.

## betPawa profile / offline findings

See [`../../docs/operator-discovery/betpawa.md`](../../docs/operator-discovery/betpawa.md).
Market presets are user-supplied and unverified; no live selectors, authenticated
storageState, current/next seed exposure scan, or OCR were added. The post-round
aggregate CLI is `npm run operator:diagnose -- input.json new-report.json`.

Ordinary 429 responses stop collection for >=60s, and 401/403 for >=30 minutes;
longer valid Retry-After values are honored up to seven days. This includes WSS
handshakes and bridged browser sockets. Browser sockets are bounded to four open
and eight attempts/minute, with no access-control evasion. Health persists the
next eligible attempt. Anonymous history needs an inspected history-only selector
recipe; the live betPawa profile deliberately has none yet.

## Local normal-browser companion (separate from this worker)

For user-owned desktop login/capture, see [the local companion scope](../../docs/LOCAL-COMPANION.md)
and `/companion`. It does not weaken the hosted public-browser restrictions.
The actual betPawa protocol and a validated adaptive range predictor are still
not implemented by that generic capture build.
