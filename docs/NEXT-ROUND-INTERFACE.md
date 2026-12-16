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

## Ready-made links and a runnable guest test

Follow-up: the main source selector now always offers a ready **Balance public
test**, **SPRIBE Aviator demo**, **betPawa Uganda Aviator**, plus the user's saved
casinos. Guests are not confronted with an empty selector. Default is the public
test: press **Run public test**, with no typing, AI, login or database requirement.
It fetches the existing real validated `/api/public-lab` report and displays its
payout probabilities on the main result card. It explicitly says **not Aviator**,
**NOT LIVE**, **0 live rounds** and **calculation test**. It does not activate a
casino model or test next-round Aviator accuracy. Changed selections/Stop abort
pending reads and remove the previous source's numbers. Invalid, failed or expired
reports show no fallback odds. Re-running uses the upstream cache policy; it is
not another played casino round.

Clean launch links added (primary pages fetched):

- https://demo.spribe.io/launch/aviator?currency=USD&lang=EN — responded with a game
  launch/connection page; gameplay and history transport not verified. Only the
  clean launch URL is stored; the ephemeral redirect's player/token URL is not.
- https://www.betpawa.ug/casino/game/3187 — official page returned Aviator by
  SPRIBE and its product description. This verifies a game link, not its live
  transport/formula. The companion official product page
  https://www.betpawa.ug/aviator-crash-game says it has no free-play mode.
- https://spribe.co/games/aviator — official game/provider description.

Both game links open externally with no embedded login/cookies; no game iframe
or bet placement is added. Aviator choices have **GAME LINK · NO FEED** labels.
Run on an unconnected Aviator preset shows waiting, never Balance probabilities.
A signed-in user's **Save betPawa preset** button saves/selects the known clean
URL using the existing authenticated connect endpoint and RLS. Existing Uganda
Aviator landing/game-path records are reused instead of duplicated. Saving is
explicit; public/test selection never writes to the tenant. Other markets are
not automatically added or presented as tested. Setup also offers the cards and
prefills the Uganda link, so no user-supplied URL is needed for this preset.

Neither live feed hosting nor fairness/history capture became available merely
by adding these links. No casino account, session, deposit or bet was created.
Live prediction acceptance remains incomplete. Browser source-contract fixtures
are not actual casino-stream validation; see the PR for execution results.
