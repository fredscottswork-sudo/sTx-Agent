# Main run-to-result interface

The home page opens `/test`, now labeled **Next-round odds**, not the calculation
lab. Flow: choose a saved enabled casino, choose a target (default 2x), press
**Run next-round odds**. A ready card puts the casino name, probability of reaching
the chosen multiplier, all ten target probabilities, confidence and SKIP/stake 0
in one place. Technical provenance is collapsed. Run refreshes every 15 seconds;
Stop clears the displayed result. No AI/provider request, betting or cashout
request is made by either action.

“Casino” names the selected source; it is not a model recommending which casino
will pay next. The main number is explicitly a probability, not an invented exact
next crash multiplier. The source's last published multiplier is not used as the
forecast headline. The Balance lab remains a separate secondary link and never
supplies a casino's live odds.

The combined output uses the existing verified-history/frozen-residual-model
endpoint and its existing holdout gates, not an average of unvalidated probes or
AI opinions. Baseline estimates are marked PROVISIONAL / BASELINE ONLY. A
baseline uses the configured formula variant's theoretical retention assumption;
it does not independently establish that the casino implements that variant.
Eligible Tier 4 results are labeled VALIDATED PROBABILITIES, not exact outcomes.
This simplified view intentionally enables no staking recommendation even when a
probability model is available.

## Display gates

The API now binds both baseline and model responses to `operator_id`,
`generated_at` and the latest verified `based_on` round identity/time. The browser
requires all of the following before showing numbers:

- selected casino equals response operator;
- enabled source with a current worker lease and heartbeat <=45 seconds old;
- a fresh observed result <=45 seconds old from that specific source;
- no telemetry error;
- latest observed round equals the response's latest verified round;
- verified round <=120 seconds old; issued/received forecast <=30 seconds old;
- full ordered monotonic ten-target curve and consistent confidence/tier.

New round, operator change, Stop, missing provenance, feed loss, schema error or
expiry removes odds rather than reusing another source or the public lab.
Snapshots are checked every second. A result is for the next upcoming round after
the named verified result; a future round ID is not fabricated.

## Still incomplete

Existing betPawa collection is not implemented and no durable collector is
hosted. Therefore its real screen is expected to show **Waiting for casino data**,
not fabricated live numbers. A UI revision does not complete that integration or
establish prediction improvement. No new verified rounds, source accounts,
subscriptions or user credentials were created by this work.

## Coverage

Unit specifications cover source/round binding, expiry, partial/malformed curves,
wrong confidence labels, low nonzero odds, API provenance and presentation of
synthetic baseline/validated cards. Browser checks cover Run/Stop, target choice,
guest/missing-casino state, no substituted lab odds and accessibility on desktop
and mobile. Synthetic ready-state presentation tests are not a successful live
casino session. Final execution/deployment status is recorded on PR 4.
