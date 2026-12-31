"""Redis pub/sub for inventory deltas. PostgreSQL remains authoritative:
a Redis outage only degrades realtime (clients re-fetch REST snapshot),
it can never double-sell. Local/test without VENTORA_REDIS_URL uses fakeredis.
"""
import json
import logging

from app.core.config import get_settings

log = logging.getLogger("ventora.realtime")
_fake = None
_fake_server = None


def channel(occurrence_id) -> str:
    return f"ventora:inventory:{occurrence_id}"


def sync_redis():
    global _fake, _fake_server
    url = get_settings().redis_url
    if url:
        import redis
        return redis.Redis.from_url(url, socket_connect_timeout=2, socket_timeout=2)
    if get_settings().environment in {"local", "demo", "test"}:
        if _fake is None:
            import fakeredis
            _fake_server = fakeredis.FakeServer()
            _fake = fakeredis.FakeRedis(server=_fake_server)
        return _fake
    return None


def async_redis():
    url = get_settings().redis_url
    if url:
        import redis.asyncio as aioredis
        return aioredis.from_url(url, socket_connect_timeout=2)
    if get_settings().environment in {"local", "demo", "test"}:
        import fakeredis.aioredis
        # Share the same fake server as sync_redis so publishes are visible.
        sync_redis()
        return fakeredis.aioredis.FakeRedis(server=_fake_server)
    return None


def publish_inventory(occurrence_id, payload: dict) -> bool:
    """Best-effort publish after DB commit. Returns False on outage (degraded)."""
    try:
        client = sync_redis()
        if client is None:
            return False
        client.publish(channel(occurrence_id), json.dumps(payload))
        return True
    except Exception:
        log.warning("inventory publish failed; realtime degraded, DB state is authoritative")
        return False
