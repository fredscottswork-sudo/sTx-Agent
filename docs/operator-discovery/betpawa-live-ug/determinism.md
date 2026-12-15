# betPawa UG: determinism matrix

Dataset: `betpawa-live-ug` · updated 2026-12-15 · classification **UNRESOLVED**.

No live captures or verified seed export were supplied. UNTESTED is an outstanding acceptance gap, not a negative finding. No D-tier or statistical-only classification has been earned.

| Vector | Test | Verdict | Samples | Missing evidence |
|---|---|---|---:|---|
| V1 | Full seed pre-reveal | **UNTESTED** | 0 | No authorized pre-takeoff capture joined to 200 verified revealed rounds. |
| V4 | Result in pre-settlement object | **UNTESTED** | 0 | No authorized round-object capture across 200 rounds. No 10 Hz polling performed. |
| V5 | WebSocket arrival / render timing | **UNTESTED** | 0 | No same-clock WS arrival and DOM render capture across 200 rounds. |
| V2 | Hash-chain relations | **UNTESTED** | 0 | No 500 verified consecutive round seed export. |
| V3 | Server seed reuse | **UNTESTED** | 0 | No 1,000 verified round seed export; no bets placed. |
| V6 | Seed generator diagnostics | **UNTESTED** | 0 | No 1,000 verified seed sample or authorized generator specification. No live seed search. |
| V7 | Explicit demo / live comparison | **UNTESTED** | 0 | No explicitly authorized paired live/demo export. No sibling-host enumeration. |
| V8 | Signal / render timing | **UNTESTED** | 0 | No same-clock signal/render capture or server acceptance measurements. No cashout actions. |

## Modules and scope

All eight offline diagnostic entry points are in `aviator/src/lib/determinism/probes.ts`. Run the feature-flagged CLI described in `docs/operator-discovery/PROBES.md`. A result applies only to the supplied export; it does not establish independent timestamp provenance or promote a live forecast. V5/V8 measure render lead, not cashout acceptance. Demo data never enters live-model calibration.

Pending tickets: `betpawa-live-ug-V1`, `betpawa-live-ug-V2`, `betpawa-live-ug-V3`, `betpawa-live-ug-V4`, `betpawa-live-ug-V5`, `betpawa-live-ug-V6`, `betpawa-live-ug-V7`, `betpawa-live-ug-V8`. See `docs/operator-discovery/TODO.md`.
