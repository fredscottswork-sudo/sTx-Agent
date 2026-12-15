# Aviator intelligence terminal

Verification-first Next.js 15 application. Independent of the existing STX Python
agent in the repository root. **Release state: development preview, not v1.0.0.**

## Run

```sh
cd aviator
npm ci
cp .env.example .env.local
# Configure the Supabase development project in .env.local.
npm run dev
```

Guest mode renders honest empty states and the theoretical full survival curve.
Sign in at `/settings`, confirm your email, create a workspace, then register an
operator and providers. Credentials are never prepopulated.

## Routes

- `/dashboard`: tenant round stream, per-chip verification, posterior curve, SKIP
  contract, actual session P&L and audit activity when available.
- `/engine`: tier requests, explicit evidence gates, assumptions, compiled WASM
  verifier workbench, bounded multi-worker integer/timestamp-seconds recovery.
- `/agents`: six roles, four routing modes, per-run budget reservations, live
  transcripts, tool-free analysis. No autonomous shell, wagering, or PR merging.
- `/keys`: eight provider types, pgsodium write-only storage, masked reads, live key
  probe, per-model pricing. Compatible hosts require a server allowlist.
- `/backtest`: configuration, real run history, all mandatory baseline rows, equity
  curves and metrics. No fabricated numerical report when a run does not exist.
- `/operators`: normalized REST feeds, formula auto-detection, enable/pause, selected
  forecast operator. URL-only discovery and persistent REST/WSS/browser worker are
  implemented; an always-on worker host still must be provisioned. See `worker/README.md`.
- `/settings`: Auth, tenant creation, bankroll/risk/grid settings, expiring sessions.

## Test

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
python3.12 -m venv .venv
.venv/bin/pip install -r modelling/requirements.txt
.venv/bin/python -m unittest discover -s modelling -p 'test_*.py' -v
```

`public/wasm` contains the real wasm-pack build, not a placeholder. CI builds and
tests Rust, and the checked-in binary is cross-checked against independent WebCrypto
vectors. Do not hand-edit generated bindings. See [DEPLOY.md](DEPLOY.md) for rebuilds.

## Formula

Spribe: `SHA-512(server + client1 + client2 + client3)`; first 52 bits `h`;
`max(1, floor(97 * 2^52 / (2^52 - h)) / 100)`. Studio reverses the seed order
and uses 96. Commitment is `SHA-256(server)`.

No sequence-derived edge is enabled without chronological out-of-sample validation.
A known client prefix does not narrow a uniformly unknown server seed. A hash-chain
pattern alone does not supply all future hash inputs. Tier 0 always emits SKIP.

[Architecture](ARCHITECTURE.md) · [Acceptance ledger](ACCEPTANCE.md) · [Deployment](DEPLOY.md)

## Simpler connections and automated evaluation

Operators → paste a public site or authorized endpoint → **Detect & connect**.
Optional keys are encrypted Bearer credentials scoped to the direct API. Connection
health distinguishes waiting/connecting/live/stale/blocked; published observations
without complete seed evidence remain visibly unverified. Backtest → choose source
→ **Run backtest** enqueues the full Python pipeline, not instructions for manual setup.

A persistent worker is required behind these controls; it is **not hosted by Vercel**.
Deployment commands, interface support, DNS-pinning/browser isolation and the
40k advanced model holdout policy are documented in [worker/README.md](worker/README.md).
No model advantage or real operator connection has been demonstrated yet.
