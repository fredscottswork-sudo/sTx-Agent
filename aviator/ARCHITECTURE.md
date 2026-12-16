# Aviator / architecture and invariants

An isolated Next.js 15 application in `aviator/`, preserving the existing STX agent.

1. **Trust boundary:** raw operator payload → strict adapter schema → exact SHA-512 verification → independent SQL verification → append-only round/evidence rows. Unrevealed or ambiguous rounds are not verified. Mismatches are quarantined (`crash_verified = NULL`) and audited. No live endpoints are invented.
2. **Tenancy:** Supabase Auth → tenant membership → RLS on every table. Browser uses publishable key and user JWT only. Worker service credentials remain server-side. Keys have no SELECT policy and no client grants.
3. **Forecasts:** full survival curve; deterministic requires complete input and validated pre-round provenance, not just a seed or a chain pattern. Client-seed knowledge alone leaves the uniform-server distribution unchanged. Tier 4 disabled until strict chronological validation.
4. **Execution:** bounded Supabase ingestion invocations, external endpoints explicitly allowlisted, active expiring sessions only. Realtime broadcasts tenant-filtered round inserts. Persistent WebSocket / browser collectors require separately hosted workers; Edge invocations are not durable browser runtimes.
5. **Backtests:** offline Python 3.12, chronological folds, minimum 25k verified training + 5k out-of-sample; config and git SHA persisted. Baseline losses are shown, not hidden. No synthetic rounds count toward coverage.
6. **Secrets:** pgsodium vault migration is applied to development; fail closed if extension unavailable. No plaintext fallback.
7. **Delivery:** current Arena branch only. Preview first. Main merge and v1.0.0 require passing acceptance gates; incomplete capabilities remain explicitly blocked rather than a false production release.

## Intentional corrections

- `numeric(20,2)` instead of `(10,2)` to hold mathematically valid 52-bit tails.
- A 52-bit prefix alone tests crash arithmetic; it is not a complete seed/commitment vector.
- Knowing first-three client seeds does not provide a statistical edge against an unknown uniform server seed.
- Detecting a forward hash chain is not proof of future reuse or of unknown client seeds.
- Net expected return is `p*x-1`; 0.97 is already embedded in the baseline, not charged twice.

## Connection and residual-model workers

URL discovery uses public read-only references, bounded same-site asset inspection
and pinned public DNS for each actual TLS/WSS connection. Keys never travel to
discovered assets. A leased always-on worker handles native sockets, isolated
browsers and REST; Vercel handles short authenticated onboarding/inference requests.
Observations and verified rounds are different append-only datasets. Running
multiplier ticks cannot become settled crash outcomes. Later full seed evidence
can verify a previously observed ID without overwriting either record.

Backtests use an authenticated queue, per-operator coverage gate, exclusive leases
and atomic publication. Advanced candidates use strictly lagged features, separate
fit/calibrate/select/final boundaries, calibrated monotone survival probabilities
and a conservative block-loss Brier gate. Private frozen artifact inference in
TypeScript is parity-tested against Python; missing/stale/unproven evidence falls
back to Tier 0. Worker hosting remains a deployment prerequisite, not an Edge cron.
