"""Always-on inbox monitoring for important email."""

from .service import MonitorService, build_gmail_service

__all__ = ["MonitorService", "build_gmail_service"]
