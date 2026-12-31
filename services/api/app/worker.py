"""Outbox worker entry point (5.7).

Usage: python -m app.worker [--once] [--interval-seconds N]
Local adapters capture only; no real email/push is sent. Delivery
failures retry with backoff and dead-letter for admin review; they never
undo committed domain state (e.g. a paid order).
"""
import argparse
import time

from app.core.db import SessionLocal
from app.modules.notifications.service import process_outbox


def main() -> None:
    parser = argparse.ArgumentParser(description="VENTORA outbox worker")
    parser.add_argument("--once", action="store_true", help="process one batch and exit")
    parser.add_argument("--interval-seconds", type=int, default=30)
    args = parser.parse_args()
    while True:
        with SessionLocal() as db:
            result = process_outbox(db)
        print(f"outbox: {result}", flush=True)
        if args.once:
            return
        time.sleep(max(1, args.interval_seconds))


if __name__ == "__main__":
    main()
