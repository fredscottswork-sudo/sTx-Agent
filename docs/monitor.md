# Inbox monitor

`stx monitor` watches your Gmail inbox for **important, unread** messages and
records each new one once. It runs 24/7 as a background service.

It is read-only: it never marks mail read, moves, deletes, or sends anything.

## One-time Gmail setup

1. In Google Cloud Console, create an OAuth client (type: Desktop app) and
   enable the Gmail API.
2. Obtain a refresh token for the scope
   `https://www.googleapis.com/auth/gmail.readonly`.
3. Store the values in the service environment file, never in the repo:

   ```
   GMAIL_CLIENT_ID=...
   GMAIL_CLIENT_SECRET=...
   GMAIL_REFRESH_TOKEN=...
   STX_MONITOR_WEBHOOK_URL=https://example.com/hook   # optional
   ```

## Commands

```bash
stx monitor once                 # check now, print any new alerts as JSON
stx monitor run --interval 300   # poll every 5 minutes until stopped
stx monitor run --query "from:(vercel.com OR supabase.io) is:unread"
```

## Where results go

All under `<workspace>/.stx/monitor/` (git-ignored):

- `alerts.jsonl`: one JSON line per new important email (sender, subject, date, snippet).
- `state.json`: IDs already alerted on, so you are not notified twice.

If a webhook is configured, each new alert is also POSTed as JSON
`{"source": "stx-monitor", "alert": {...}}`. Webhooks must use https
(plain http is allowed only for localhost).

## Running 24/7

Use `deploy/stx-monitor.service` with systemd:

```bash
sudo cp deploy/stx-monitor.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now stx-monitor
journalctl -u stx-monitor -f
```

Failures back off exponentially (up to 30 minutes). Invalid or revoked
credentials stop the service with exit code 2, so systemd and the logs
surface the problem instead of retrying forever.

## Limits

- Email content is sent to nothing except the webhook you configure.
- The monitor needs a host that can reach `gmail.googleapis.com` and
  `oauth2.googleapis.com`. Sandboxed agent environments often block these.
