"""In-process auth rate limiter (per-instance only; use Redis before scaling)."""
import threading
import time

from app.core.config import get_settings
from app.core.errors import ApiError

_hits: dict[str, list[float]] = {}
_lock = threading.Lock()


def check_rate_limit(key: str) -> None:
    s = get_settings()
    now = time.monotonic()
    with _lock:
        hits = [t for t in _hits.get(key, []) if now - t < s.auth_rate_window_seconds]
        if len(hits) >= s.auth_rate_limit:
            raise ApiError(429, "RATE_LIMITED", "Too many attempts. Try again later.")
        hits.append(now)
        _hits[key] = hits


def reset_rate_limits() -> None:
    with _lock:
        _hits.clear()
