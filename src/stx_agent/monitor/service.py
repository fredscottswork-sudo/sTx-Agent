"""Polling service that turns new important emails into alerts.

State and alerts live under the workspace (default ``.stx/monitor``), which is
git-ignored. The service only reads email metadata and snippets; it never
marks messages read, moves, deletes, or sends anything.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import signal
import sys
import time
from typing import Any, Callable, Iterable
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from ..errors import ConfigError, STXError
from .gmail import EmailSummary, GmailSource, MonitorAuthError

STATE_FILE = "state.json"
ALERTS_FILE = "alerts.jsonl"
MAX_SEEN_IDS = 5_000
MIN_INTERVAL_SECONDS = 30
MAX_BACKOFF_SECONDS = 1_800


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@dataclass
class MonitorState:
    seen_ids: list[str] = field(default_factory=list)

    @classmethod
    def load(cls, path: Path) -> "MonitorState":
        if not path.exists():
            return cls()
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            raise STXError(f"Monitor state file is unreadable: {path} ({exc}). Move it aside to reset.") from exc
        ids = data.get("seen_ids", []) if isinstance(data, dict) else []
        return cls([str(item) for item in ids if isinstance(item, str)])

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        trimmed = self.seen_ids[-MAX_SEEN_IDS:]
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps({"seen_ids": trimmed, "updated_at": _utc_now()}, indent=2), encoding="utf-8")
        os.replace(tmp, path)
        self.seen_ids = trimmed


Notifier = Callable[[dict[str, Any]], None]


def _valid_webhook(url: str) -> str:
    parts = urlsplit(url)
    if parts.scheme == "https" and parts.hostname:
        return url
    if parts.scheme == "http" and parts.hostname in {"127.0.0.1", "localhost"}:
        return url
    raise ConfigError("Webhook URL must be https (or http on localhost).")


def webhook_notifier(url: str, *, timeout: float = 10.0) -> Notifier:
    target = _valid_webhook(url)

    def notify(alert: dict[str, Any]) -> None:
        body = json.dumps({"source": "stx-monitor", "alert": alert}).encode("utf-8")
        request = Request(target, data=body, method="POST", headers={"Content-Type": "application/json"})
        with urlopen(request, timeout=timeout) as response:
            response.read(1024)

    return notify


class MonitorService:
    def __init__(
        self,
        source: Any,
        workspace_root: Path,
        *,
        notifiers: Iterable[Notifier] = (),
        log: Callable[[str], None] = lambda message: print(message, file=sys.stderr, flush=True),
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self.source = source
        self.directory = workspace_root / ".stx" / "monitor"
        self.state_path = self.directory / STATE_FILE
        self.alerts_path = self.directory / ALERTS_FILE
        self.notifiers = list(notifiers)
        self._log = log
        self._sleep = sleep
        self._stop = False

    def poll_once(self) -> list[dict[str, Any]]:
        """Check the inbox once; return the alerts emitted for new messages."""
        state = MonitorState.load(self.state_path)
        seen = set(state.seen_ids)
        matches: list[EmailSummary] = self.source.list_important_unread()
        new = [m for m in matches if m.message_id and m.message_id not in seen]
        alerts: list[dict[str, Any]] = []
        for email in new:
            alert = {"detected_at": _utc_now(), **email.as_dict()}
            self._append_alert(alert)
            for notify in self.notifiers:
                try:
                    notify(alert)
                except (OSError, STXError) as exc:
                    self._log(f"[monitor] notifier failed: {type(exc).__name__}: {exc}")
            state.seen_ids.append(email.message_id)
            alerts.append(alert)
        # Save after alerts so a crash re-alerts (at-least-once) rather than silently dropping.
        state.save(self.state_path)
        return alerts

    def _append_alert(self, alert: dict[str, Any]) -> None:
        self.directory.mkdir(parents=True, exist_ok=True)
        with self.alerts_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(alert, ensure_ascii=False) + "\n")

    def stop(self, *_: object) -> None:
        self._stop = True

    def run_forever(self, interval_seconds: float) -> int:
        """Poll until stopped. Failures back off exponentially instead of crashing."""
        interval = max(float(interval_seconds), MIN_INTERVAL_SECONDS)
        signal.signal(signal.SIGTERM, self.stop)
        signal.signal(signal.SIGINT, self.stop)
        failures = 0
        self._log(f"[monitor] started; polling every {int(interval)}s. Alerts: {self.alerts_path}")
        while not self._stop:
            try:
                alerts = self.poll_once()
                failures = 0
                for alert in alerts:
                    self._log(f"[monitor] NEW: {alert['subject']} — from {alert['from']} ({alert['date']})")
                wait = interval
            except MonitorAuthError as exc:
                # Credentials will not fix themselves; stop so a supervisor surfaces it.
                self._log(f"[monitor] fatal: {exc}")
                return 2
            except (STXError, URLError, OSError) as exc:
                failures += 1
                wait = min(interval * (2 ** failures), MAX_BACKOFF_SECONDS)
                self._log(f"[monitor] poll failed ({type(exc).__name__}: {exc}); retrying in {int(wait)}s")
            self._sleep_interruptible(wait)
        self._log("[monitor] stopped.")
        return 0

    def _sleep_interruptible(self, seconds: float) -> None:
        end = time.monotonic() + seconds
        while not self._stop:
            remaining = end - time.monotonic()
            if remaining <= 0:
                return
            self._sleep(min(remaining, 1.0))


def build_gmail_service(workspace_root: Path, *, query: str | None, webhook_url: str | None) -> MonitorService:
    kwargs: dict[str, Any] = {}
    if query:
        kwargs["query"] = query
    source = GmailSource.from_environment(**kwargs)
    notifiers: list[Notifier] = []
    if webhook_url:
        notifiers.append(webhook_notifier(webhook_url))
    return MonitorService(source, workspace_root, notifiers=notifiers)
