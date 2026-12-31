import json
import logging
import re
import sys

_SECRET = re.compile(r"(?i)(password|token|secret|authorization|cookie|credential)([\"'=:\s]+)([^\s\"',}]+)")


def redact(text: str) -> str:
    return _SECRET.sub(r"\1\2[redacted]", text)


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "level": record.levelname,
            "logger": record.name,
            "message": redact(record.getMessage()),
        }
        for key in ("request_id", "method", "path", "status", "duration_ms"):
            if hasattr(record, key):
                payload[key] = getattr(record, key)
        return json.dumps(payload)


def configure_logging() -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger("ventora")
    root.handlers = [handler]
    root.setLevel(logging.INFO)
    root.propagate = False
