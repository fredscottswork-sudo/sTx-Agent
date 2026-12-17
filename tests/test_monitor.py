from __future__ import annotations

import io
import json
from pathlib import Path
import tempfile
import unittest
from urllib.error import HTTPError
from urllib.request import Request

from stx_agent.errors import ConfigError
from stx_agent.monitor.gmail import GmailSource, MonitorAuthError
from stx_agent.monitor.service import MonitorService, webhook_notifier


class _Response(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class FakeGmail:
    """Routes Gmail API requests to canned JSON; records every request URL."""

    def __init__(self, messages: list[dict]) -> None:
        self.messages = messages
        self.urls: list[str] = []
        self.token_calls = 0

    def __call__(self, request: Request):
        self.urls.append(request.full_url)
        if request.full_url.startswith("https://oauth2.googleapis.com/token"):
            self.token_calls += 1
            return _Response(json.dumps({"access_token": "tok", "expires_in": 3600}).encode())
        assert request.get_header("Authorization") == "Bearer tok"
        if "/messages?" in request.full_url:
            refs = [{"id": m["id"], "threadId": m["id"]} for m in self.messages]
            return _Response(json.dumps({"messages": refs}).encode())
        message_id = request.full_url.split("/messages/")[1].split("?")[0]
        for message in self.messages:
            if message["id"] == message_id:
                return _Response(json.dumps(message).encode())
        raise AssertionError(request.full_url)


def _email(message_id: str, subject: str) -> dict:
    return {
        "id": message_id,
        "snippet": f"snippet {subject}",
        "payload": {
            "headers": [
                {"name": "From", "value": "Sender <s@example.com>"},
                {"name": "Subject", "value": subject},
                {"name": "Date", "value": "Tue, 15 Dec 2026 20:34:21 +0000"},
            ]
        },
    }


class GmailSourceTests(unittest.TestCase):
    def test_lists_and_summarizes_important_unread_messages(self) -> None:
        fake = FakeGmail([_email("m1", "Deploy failed")])
        source = GmailSource("id", "secret", "refresh", transport=fake)
        emails = source.list_important_unread()
        self.assertEqual(len(emails), 1)
        self.assertEqual(emails[0].subject, "Deploy failed")
        self.assertEqual(emails[0].sender, "Sender <s@example.com>")
        self.assertIn("is%3Aimportant", fake.urls[1])

    def test_access_token_is_cached_between_polls(self) -> None:
        fake = FakeGmail([])
        source = GmailSource("id", "secret", "refresh", transport=fake)
        source.list_important_unread()
        source.list_important_unread()
        self.assertEqual(fake.token_calls, 1)

    def test_missing_credentials_are_rejected(self) -> None:
        with self.assertRaises(MonitorAuthError):
            GmailSource("", "", "")

    def test_rejected_credentials_raise_auth_error(self) -> None:
        def denied(request: Request):
            raise HTTPError(request.full_url, 401, "Unauthorized", {}, None)

        with self.assertRaises(MonitorAuthError):
            GmailSource("id", "secret", "refresh", transport=denied).list_important_unread()


class MonitorServiceTests(unittest.TestCase):
    def test_new_messages_alert_once_and_are_recorded(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            fake = FakeGmail([_email("m1", "Deploy failed"), _email("m2", "Verify email")])
            delivered: list[dict] = []
            service = MonitorService(GmailSource("id", "secret", "refresh", transport=fake), root, notifiers=[delivered.append])

            first = service.poll_once()
            second = service.poll_once()

            self.assertEqual([a["message_id"] for a in first], ["m1", "m2"])
            self.assertEqual(second, [])
            self.assertEqual(len(delivered), 2)
            lines = (root / ".stx" / "monitor" / "alerts.jsonl").read_text(encoding="utf-8").splitlines()
            self.assertEqual(len(lines), 2)
            state = json.loads((root / ".stx" / "monitor" / "state.json").read_text(encoding="utf-8"))
            self.assertEqual(state["seen_ids"], ["m1", "m2"])

    def test_failing_notifier_does_not_drop_the_alert(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            fake = FakeGmail([_email("m1", "Important")])

            def broken(alert: dict) -> None:
                raise OSError("webhook down")

            logs: list[str] = []
            service = MonitorService(GmailSource("id", "secret", "refresh", transport=fake), root, notifiers=[broken], log=logs.append)
            self.assertEqual(len(service.poll_once()), 1)
            self.assertTrue(any("notifier failed" in line for line in logs))
            self.assertEqual(service.poll_once(), [])

    def test_run_forever_stops_on_auth_failure(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            def denied(request: Request):
                raise HTTPError(request.full_url, 400, "Bad", {}, None)

            service = MonitorService(GmailSource("id", "secret", "refresh", transport=denied), Path(temp), log=lambda _m: None)
            self.assertEqual(service.run_forever(30), 2)


class WebhookTests(unittest.TestCase):
    def test_rejects_plain_http_for_remote_hosts(self) -> None:
        with self.assertRaises(ConfigError):
            webhook_notifier("http://example.com/hook")

    def test_accepts_https_and_loopback_http(self) -> None:
        webhook_notifier("https://example.com/hook")
        webhook_notifier("http://127.0.0.1:9000/hook")


if __name__ == "__main__":
    unittest.main()
