"""Gmail API source for the inbox monitor (standard library only).

Credentials are read from the environment, never from configuration files:

    GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN

The refresh token must have been issued for the read-only Gmail scope
(https://www.googleapis.com/auth/gmail.readonly).
"""

from __future__ import annotations

from dataclasses import dataclass
import json
import os
import time
from typing import Any, Callable
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from ..errors import STXError

TOKEN_URL = "https://oauth2.googleapis.com/token"
API_BASE = "https://gmail.googleapis.com/gmail/v1/users/me"
DEFAULT_QUERY = "is:important is:unread in:inbox"
_HEADERS = ("From", "Subject", "Date")
_TIMEOUT_SECONDS = 20


class MonitorAuthError(STXError):
    """Raised when Gmail credentials are missing or rejected."""


@dataclass(frozen=True)
class EmailSummary:
    message_id: str
    sender: str
    subject: str
    date: str
    snippet: str

    def as_dict(self) -> dict[str, str]:
        return {
            "message_id": self.message_id,
            "from": self.sender,
            "subject": self.subject,
            "date": self.date,
            "snippet": self.snippet,
        }


Transport = Callable[[Request], Any]


def _default_transport(request: Request) -> Any:
    return urlopen(request, timeout=_TIMEOUT_SECONDS)


class GmailSource:
    """Lists matching inbox messages using the Gmail REST API."""

    def __init__(
        self,
        client_id: str,
        client_secret: str,
        refresh_token: str,
        *,
        query: str = DEFAULT_QUERY,
        max_results: int = 50,
        transport: Transport | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if not (client_id and client_secret and refresh_token):
            raise MonitorAuthError("Gmail monitor needs GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN.")
        self._client_id = client_id
        self._client_secret = client_secret
        self._refresh_token = refresh_token
        self.query = query
        self.max_results = max(1, min(max_results, 500))
        self._transport = transport or _default_transport
        self._clock = clock
        self._access_token: str | None = None
        self._token_expires_at = 0.0

    @classmethod
    def from_environment(cls, **kwargs: Any) -> "GmailSource":
        return cls(
            os.environ.get("GMAIL_CLIENT_ID", ""),
            os.environ.get("GMAIL_CLIENT_SECRET", ""),
            os.environ.get("GMAIL_REFRESH_TOKEN", ""),
            **kwargs,
        )

    def _request_json(self, request: Request) -> dict[str, Any]:
        try:
            with self._transport(request) as response:
                payload = json.loads(response.read().decode("utf-8"))
        except HTTPError as exc:
            if exc.code in (400, 401, 403):
                raise MonitorAuthError(f"Gmail API rejected the request (HTTP {exc.code}); check credentials and scopes.") from exc
            raise STXError(f"Gmail API error (HTTP {exc.code}).") from exc
        except URLError as exc:
            raise STXError(f"Gmail API unreachable: {exc.reason}") from exc
        except (ValueError, OSError) as exc:
            raise STXError(f"Gmail API returned an unreadable response: {exc}") from exc
        if not isinstance(payload, dict):
            raise STXError("Gmail API returned an unexpected response shape.")
        return payload

    def _ensure_access_token(self) -> str:
        if self._access_token and self._clock() < self._token_expires_at:
            return self._access_token
        body = urlencode(
            {
                "client_id": self._client_id,
                "client_secret": self._client_secret,
                "refresh_token": self._refresh_token,
                "grant_type": "refresh_token",
            }
        ).encode("utf-8")
        request = Request(TOKEN_URL, data=body, method="POST", headers={"Content-Type": "application/x-www-form-urlencoded"})
        payload = self._request_json(request)
        token = payload.get("access_token")
        if not isinstance(token, str) or not token:
            raise MonitorAuthError("Google did not return an access token; the refresh token may be revoked.")
        expires_in = payload.get("expires_in", 3600)
        lifetime = float(expires_in) if isinstance(expires_in, (int, float)) else 3600.0
        self._access_token = token
        # Refresh a minute early so a request never starts with an expired token.
        self._token_expires_at = self._clock() + max(lifetime - 60.0, 30.0)
        return token

    def _api_get(self, path: str, params: list[tuple[str, str]]) -> dict[str, Any]:
        url = f"{API_BASE}/{path}?{urlencode(params)}"
        request = Request(url, headers={"Authorization": f"Bearer {self._ensure_access_token()}"})
        return self._request_json(request)

    def list_important_unread(self) -> list[EmailSummary]:
        listing = self._api_get("messages", [("q", self.query), ("maxResults", str(self.max_results))])
        refs = listing.get("messages") or []
        summaries: list[EmailSummary] = []
        for ref in refs:
            if not isinstance(ref, dict) or not isinstance(ref.get("id"), str):
                continue
            params = [("format", "metadata")] + [("metadataHeaders", name) for name in _HEADERS]
            message = self._api_get(f"messages/{ref['id']}", params)
            summaries.append(_summarize(message))
        return summaries


def _summarize(message: dict[str, Any]) -> EmailSummary:
    headers = {}
    payload = message.get("payload") or {}
    for header in payload.get("headers") or []:
        if isinstance(header, dict) and isinstance(header.get("name"), str):
            headers[header["name"].lower()] = str(header.get("value", ""))
    return EmailSummary(
        message_id=str(message.get("id", "")),
        sender=headers.get("from", ""),
        subject=headers.get("subject", "(no subject)"),
        date=headers.get("date", ""),
        snippet=str(message.get("snippet", ""))[:300],
    )
