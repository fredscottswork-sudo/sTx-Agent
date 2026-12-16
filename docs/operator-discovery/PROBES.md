# Determinism evidence probes

## Actual matrix

`aviator/src/lib/determinism/matrix.json` is the committed register rendered at `/engine`.
There are 10 supplied profiles × 8 vectors = **80 UNTESTED rows**. All have zero captured rounds. Each profile has `docs/operator-discovery/<dataset>/determinism.md`; the demo is a separate dataset. The catalogue is not proof of inspected operator implementations. Arbitrary workspace operators are not classified by these profiles.

An UNTESTED verdict is an unresolved acceptance item. No operator is classified as statistical-only. No live leak, seed relation, effective-entropy bound, or accepted-cashout advantage has been established. See the 80 OPEN evidence tasks in `TODO.md`.

## Runnable modules and feature flags

From `aviator`:

```sh
DETERMINISM_PROBES=1 npm run operator:probe -- /secure/authorized-capture.json /secure/new-report.json
```

Disabled by default. Input ≤16 MiB, ≤10,000 rounds, ≤100,000 sanitized events, one operator/dataset. Output must be a new path, mode 0600; no raw seeds, headers, bodies, tokens or credentials in reports/logs. Keep captures outside Git (`aviator/data` is ignored). This CLI reads local files only; it makes no HTTP/WS requests, does not enumerate hosts or paths, recover live seeds, place bets, or issue cashouts.

The tenant `determinism_probes` flag on `/engine` unlocks a clearly labeled synthetic exact-input replay. It is separate from the CLI environment flag. It never activates a collector, treats uploaded declarations as attestations, or changes matrix verdicts.

`runner.ts` runs V1 → V4 → V5 → V2 → V3 → V6 → V7 → V8. All eight have exported callable functions in `probes.ts` and unit tests.

## Input contract

Schema: `aviator/src/lib/determinism/schema.ts`. Only Spribe exports are accepted by the diagnostic verifier; variant ambiguity needs separate operator evidence.

```ts
{
  version: 1,
  dataset: 'my-authorized-lab',
  operator_id: '<actual operator UUID>',
  authorization: 'own-or-explicitly-authorized-export',
  capture_id: '<64-hex identifier of the retained source artifact>',
  clock: 'same-monotonic-clock',
  complete_vectors: [],
  rounds: [{
    id, sequence, takeoff_ms, settled_ms,
    server_seed, client_seeds: [cs1, cs2, cs3], commitment, crash,
    commitment_ms, revealed_ms
  }],
  events: [{
    round_id, received_ms, kind: 'http' | 'ws' | 'signal',
    seed_candidates: [], // only sanitized standalone 40-character base62 candidates
    result?, final_result: false,
    dom_crash_ms?, clock_uncertainty_ms: 0
  }],
  comparison?: { dataset: 'separate-authorized-demo', rounds: [...] }
}
```

Timestamps share a monotonic clock and units. Coverage must be established by the exporter; listing a vector in `complete_vectors` is a **declaration**, not independent proof. V4 does not infer a complete 10 Hz capture from a single event. `capture_id` is an identifier, not a verified signature or automatic digest validation. Full payload harvesting and a raw-frame/DOM instrumentation exporter are **not implemented** here. Those require an authorized lab or operator-approved integration. Do not put secrets or authentication material into sanitized events.

The parser rejects duplicate round IDs/sequences, unknown event references, invalid chronology, mixed comparison identity and unsupported clock metadata. Every probe checks revealed seeds against SHA-256 commitments and the exact SHA-512 multiplier before counting observations. Invalid verified-input joins are excluded, not converted to negative findings.

## Verdict semantics

Reports carry `scope: supplied-export-only`, `promotion: NONE`, and declared-provenance warnings. CONFIRMED means the specific predicate exists in this export—not that independent pre-round provenance, continuing generator behavior, live forecast eligibility or financial exploitability was established. REFUTED means absent **within the declared complete finite sample**, never an operator-wide impossibility conclusion. Otherwise UNTESTED.

| Vector | Predicate / minimum negative coverage | Explicit limit |
|---|---|---|
| V1 | Exact 40-character server seed equals a verified later reveal; interval fully before takeoff. 200 covered rounds to refute in export. | Hashes do not count; during-flight observations do not count as pre-takeoff knowledge. Complete client inputs still needed. |
| V4 | Explicit final result matches independently seed-verified outcome before settlement. 200 covered rounds. | Separately counts pre-takeoff matches; a current multiplier is not a final result. No live polling. |
| V5 | Final WS result arrival leads DOM crash render by strictly >150 ms after subtracting twice the clock uncertainty. 200 paired rounds. | Hash-only messages do not count. No server deadline or accepted action measured. |
| V2 | SHA-256 and SHA-512 forward links; reverse links separately. 499 consecutive transitions over 500 rounds. | Gaps are not bridged; a relation does not prove future continuity or future client inputs. |
| V3 | Verified duplicate server seeds. 1,000 rounds. | No minimum bets, seat control or client-seed ownership assumed. |
| V6 | Length/alphabet/numeric deltas, character entropy and base62 chi-square with sufficient expected counts. | Recoverability remains UNTESTED. Marginal character entropy is not generator entropy; no brute-force module added. |
| V7 | Shared verified seeds across explicitly supplied distinct datasets. 1,000 rounds in each for negative export coverage. | No staging-host/path enumeration; seed overlap is not simultaneous full-input availability. |
| V8 | Result/signal arrival leads DOM render after clock-uncertainty deduction. 200 paired rounds. | Display lead only. No cashout acceptance or profitability claim; no automation. |

## Exact replay versus a live forecast

`exact.ts` supports full-input replay labels D1/D2/D3/D4/D6/D7 on explicitly authorized **fixtures**. It verifies commitment, exact input order, pre-decision timing for all four inputs, and integer-floor calculation. The output has exact multiplier, numeric confidence 1.0 **conditional on those inputs**, the full 10-point curve, `scope: authorized-fixture`, and `live_eligible: false`. Staking rejects it. The UI uses a solid frame and FIXTURE REPLAY · NOT LIVE text.

D5/D8 timing reports cannot themselves produce an exact multiplier; the replay module rejects them. There is no live D-tier promotion path, attestation authority, or live exact forecast deployed. Implementing a function does not establish an operator finding. No automatic promotion from local JSON is provided.

## Schema and calibration

Migration 012 adds nullable D1–D8/S metadata, leak-source enum, known-before-takeoff, pre-reveal, chain reference and timing delta. NULL is unknown. There is no S backfill. Chain references are same tenant and operator; self-reference and unverified D metadata are rejected. Existing append-only enforcement and RLS remain. Migration `20261215210256_aviator_012_determinism_metadata.sql` is applied to development project `plkxbsnihfhvwujzgryi`; files alone are not deployment evidence.

Tier 0 now serves the theoretical prior (`0.97/x` for Spribe) without an unvalidated empirical shift. `smoothedCandidate` is an offline Dirichlet candidate only. `evaluateTier0` uses a fixed past-only 120-round window, ≥5,000 OOS rounds and a >0.001 lower-95% block Brier improvement gate; no offline pass automatically deploys it. Runner reports calibration results/reasons. No real calibration data has been supplied; empirical adjustment is **DISABLED**, not falsely described as calibrated. Existing verifier, risk caps and chronological backtest stack remain.

## Acceptance gaps

Outstanding: authorized raw capture/export adapter; independent clock/provenance attestation; actual 200/500/1,000-round datasets; all live operator verdicts; registered empirical calibration artifact; live D-tier forecast authority. No automatic wagering/cashout or third-party exploit probes were built. These gaps are not represented as completed acceptance.

## Validation performed

- 147 Vitest tests PASS, including 28 new tests covering all eight vector functions, input rejection, export-scoped verdicts, replay labels and chronological calibration. Synthetic fixtures are not operator evidence.
- 60 desktop/mobile Playwright tests PASS, including matrix order, UNTESTED verdicts, demo selection, accessibility, and existing auth/collector/verifier screens.
- TypeScript, ESLint and production build PASS. The existing Next.js ESLint-plugin warning is unchanged.
- Remote rolled-back SQL test `supabase/tests/determinism_metadata.sql` PASS: unknown defaults, same-operator chain scope, verified-only D metadata, reveal consistency and append-only preservation. All control-plane fixtures rolled back.
- Empty authorized-fixture CLI smoke PASS; eight UNTESTED results, null empirical scores, zero network requests and zero betting actions. It was not a live operator test.
- Repository copy scan found none of the seven phrases the user asked to remove. No live measurements were substituted for the pending captures.
