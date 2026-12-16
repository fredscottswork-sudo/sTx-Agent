# STX local Aviator companion — first capture build

## What is ready, and what is not

This is a local browser companion and bounded paper-test recorder, not a verified
betPawa adapter or a validated range predictor. It can observe approved normal
WebSocket JSON/Socket.IO messages, require an explicit upcoming round and close
time, freeze a provisional reference band before that reported time, and score
a later matched result. The real betPawa/Spribe protocol is still UNTESTED.
Unsupported/missing fields, binary frames, stale clocks or late events show WAIT.
It has no ENTER or automatic betting/cashout/withdrawal path.

The displayed 1.20x–below 5.00x band is FIXED under a 97% retention assumption,
not a trained dynamic next-crash range. All ten underlying baseline probabilities
are available in collapsed diagnostics. AI is never used. Collecting results does
not itself establish better forecasts, and these unverified observations do not
activate or train the hosted advanced model.

## Start on your own computer

1. Install **Node.js 22 or newer** from the official Node.js website.
2. Extract the entire ZIP into a normal local folder (not inside a synced/shared
   casino-credential folder). Do not run it inside the unextracted ZIP.
3. Windows: double-click **Start-Windows.cmd**. macOS/Linux: open a terminal in
   the extracted folder and run `bash Start-Mac-Linux.sh`.
4. Setup uses the pinned package lock and downloads Chromium. Allow time for
   that download. Linux may need Chromium system libraries installed by your
   administrator; do not disable the Chromium sandbox to work around failures.
5. Keep the terminal open. Visit **http://127.0.0.1:4318** on this same computer.
6. Choose the free demo or your betPawa Uganda account, then **Open game browser**.
   Sign in yourself in that browser if needed. No casino token is requested.
7. Select the observed game-message origin you recognize and confirm that you
   may collect its round messages. Start without the timing confirmation to
   inspect only sanitized round diagnostics. Never paste raw traffic or secrets.
8. The generic field/event mapping is an example contract, NOT inspected betPawa
   selectors. If the mapped round IDs/phases/deadline match your game, confirm
   timing and restart capture. If there are no mapped events, stop: a permitted
   protocol-specific adapter is still required. Do not guess fields or deadlines.
9. During a correctly mapped betting-open phase, the card can show a frozen
   PROVISIONAL reference range. It disappears before the reported close and the
   corresponding completed result is scored locally. Unmatched history and
   current flying multipliers are not scored as future outcomes.
10. Export the local paper record before restarting capture or closing the
    process. Starting capture or changing the game clears the current record.

After setup you can run `npm start` directly from the extracted folder; you do
not need to reinstall packages for each session. Use Ctrl+C to stop. If port 4318
is in use, set COMPANION_PORT to another port in 1024–65535 before starting.

## Session and data boundaries

- The server binds **127.0.0.1 only**, checks Host/Origin, accepts same-origin JSON
  controls only, and does not provide a remote token/upload endpoint. Do not
  expose it with a tunnel, port forwarding, a public host binding or remote debug.
- A separate normal, headed Chromium session handles login and permitted game
  scripts. No passwords/tokens are read by the application or sent to an AI.
  The program never exports cookies, localStorage, auth headers, HAR, screenshots,
  raw frames, server seeds, account balances or player lists.
- Only one explicitly approved observed public origin is captured at a time.
  Capture reads RECEIVED WebSocket messages only; it does not send/guess a
  subscription handshake, bypass access restrictions or invoke an account action.
- Login state remains in the local browser's ephemeral context. Close the game
  browser to end it. Chromium may use temporary files while running; protect your
  computer and do not treat this as forensic secure deletion.
- The paper record is in Node memory, at most 1,000 forecasts. Export includes
  only round IDs, origin, local timing, full baseline curve and matched results.
  Results remain SOURCE UNVERIFIED. Your mapping confirmation is not operator
  attestation, and timestamps are not independently trusted pre-round evidence.
- This program has no cloud-sync/database/admin-key requirement. The existing
  hosted app does not automatically receive this local session or paper record.

## Troubleshooting

WAIT with 0 mapped events is a protocol integration blocker, not a prediction.
A token alone does not resolve binary encoding, missing subscription semantics,
missing fairness inputs or round timing. Never share a token/raw HAR in chat.
A socket close or browser close stops capture; reconnect manually after checking
the source. Clock difference >3 seconds, a deadline <2 seconds away, a round
already started, or a deadline >30 seconds away all suppress issuance. The card
expires 1 second before the reported close; sleep/background scheduling can delay
updates. There is no latency guarantee against the casino's actual acceptance.

The generic implementation is tested with synthetic messages and a local browser
harness. Real logged-in casino capture and improved range accuracy are untested.
