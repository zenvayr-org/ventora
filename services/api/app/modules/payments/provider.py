"""5.5 payment provider abstraction + isolated test double.

NO genuine provider (sandbox or live) credentials exist for VENTORA.
The only implementation is TestDoubleProvider: it never touches a network,
never charges anything, and its hosted-checkout URL is on the reserved
.invalid TLD, clearly labelled test. Genuine provider integration remains
UNVERIFIED until authorized sandbox credentials are provided and the same
contract is exercised against that provider.
"""
import hashlib
import hmac
import json
import secrets
from typing import Protocol


class ProviderTimeout(Exception):
    pass


class ProviderError(Exception):
    pass


class PaymentProvider(Protocol):
    name: str

    def create_checkout(self, *, attempt_id, order_id, amount_minor, currency,
                        return_url, idempotency_key) -> dict: ...
    def create_refund(self, *, provider_payment_id, amount_minor, currency,
                      idempotency_key) -> dict: ...
    def get_payment_status(self, provider_payment_id) -> str | None: ...
    def get_refund_status(self, provider_refund_id) -> str | None: ...
    def verify_webhook(self, raw_body: bytes, signature: str | None) -> dict: ...


def sign(secret: str, raw_body: bytes) -> str:
    return hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()


class TestDoubleProvider:
    """Deterministic in-process double. `mode`: ok|timeout|error (checkout)."""

    name = "test_double"
    __test__ = False

    def __init__(self, webhook_secret: str, mode: str = "ok"):
        self.webhook_secret = webhook_secret
        self.mode = mode
        self.payments: dict[str, dict] = {}   # provider_payment_id -> record
        self.refunds: dict[str, dict] = {}
        self._by_idempotency: dict[str, dict] = {}

    def create_checkout(self, *, attempt_id, order_id, amount_minor, currency,
                        return_url, idempotency_key) -> dict:
        if idempotency_key in self._by_idempotency:  # provider idempotency
            return self._by_idempotency[idempotency_key]
        if self.mode == "timeout":
            raise ProviderTimeout("test double: simulated provider timeout")
        if self.mode == "error":
            raise ProviderError("test double: simulated provider error")
        pid = f"td_pay_{secrets.token_hex(10)}"
        result = {"provider_payment_id": pid, "status": "PENDING",
                  "hosted_checkout_url":
                      f"https://payments.test-double.invalid/checkout/{pid}",
                  "test_mode": True}
        self.payments[pid] = {"order_id": str(order_id), "amount_minor": amount_minor,
                              "currency": currency, "status": "PENDING"}
        self._by_idempotency[idempotency_key] = result
        return result

    def create_refund(self, *, provider_payment_id, amount_minor, currency,
                      idempotency_key) -> dict:
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]
        if self.mode == "timeout":
            raise ProviderTimeout("test double: simulated provider timeout")
        rid = f"td_ref_{secrets.token_hex(10)}"
        result = {"provider_refund_id": rid, "status": "PENDING", "test_mode": True}
        self.refunds[rid] = {"provider_payment_id": provider_payment_id,
                             "amount_minor": amount_minor, "currency": currency,
                             "status": "PENDING"}
        self._by_idempotency[idempotency_key] = result
        return result

    def get_payment_status(self, provider_payment_id):
        rec = self.payments.get(provider_payment_id or "")
        return rec["status"] if rec else None

    def get_refund_status(self, provider_refund_id):
        rec = self.refunds.get(provider_refund_id or "")
        return rec["status"] if rec else None

    # -- webhook helpers (test double signing scheme) --
    def make_event(self, event_type: str, data: dict, event_id: str | None = None):
        payload = {"id": event_id or f"td_evt_{secrets.token_hex(10)}",
                   "type": event_type, "data": data}
        raw = json.dumps(payload, sort_keys=True).encode()
        # keep double's own view in sync, like a real provider would
        pid = data.get("provider_payment_id")
        if pid in self.payments and event_type.startswith("payment."):
            self.payments[pid]["status"] = {
                "payment.succeeded": "SUCCEEDED", "payment.failed": "FAILED",
                "payment.pending": "PENDING"}.get(event_type, "PENDING")
        rid = data.get("provider_refund_id")
        if rid in self.refunds and event_type.startswith("refund."):
            self.refunds[rid]["status"] = {
                "refund.succeeded": "SUCCEEDED",
                "refund.failed": "FAILED"}.get(event_type, "PENDING")
        return raw, sign(self.webhook_secret, raw)

    def verify_webhook(self, raw_body: bytes, signature: str | None) -> dict:
        expected = sign(self.webhook_secret, raw_body)
        if not signature or not hmac.compare_digest(expected, signature.strip()):
            raise ProviderError("invalid webhook signature")
        return json.loads(raw_body.decode())


_provider: TestDoubleProvider | None = None


def get_provider(settings) -> TestDoubleProvider:
    global _provider
    if settings.payment_provider != "test_double" or settings.environment in {
            "staging", "production"}:
        # Never silently fake success: no verified genuine provider exists.
        from app.core.errors import ApiError
        raise ApiError(503, "PAYMENT_PROVIDER_UNVERIFIED",
                       "No verified payment provider is configured.")
    if _provider is None or _provider.webhook_secret != settings.payment_webhook_secret:
        _provider = TestDoubleProvider(settings.payment_webhook_secret)
    return _provider
