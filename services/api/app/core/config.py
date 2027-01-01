from functools import lru_cache

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="VENTORA_", env_file=".env", extra="ignore")

    environment: str = "local"  # local | demo | test | staging | production
    database_url: str = "postgresql+psycopg2://ventora:ventora@localhost:5432/ventora"
    redis_url: str | None = None
    secret_key: str = "local-development-only-secret-change-me"
    trusted_origins: str = "http://localhost:3000"
    cookie_secure: bool | None = None
    session_cookie_name: str = "ventora_session"
    csrf_cookie_name: str = "ventora_csrf"
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    web_session_days: int = 7
    verification_token_hours: int = 24
    reset_token_minutes: int = 60
    invitation_days: int = 7
    auth_rate_limit: int = 10
    auth_rate_window_seconds: int = 300
    # 5.3/5.4
    hold_minutes: int = 8
    max_tickets_per_hold: int = 8
    fee_bps: int = 0
    tax_bps: int = 0
    media_dir: str = "media"
    media_max_bytes: int = 5_000_000
    # 5.5 payments: ONLY the isolated test double exists; no genuine
    # provider credentials are configured or verified.
    payment_provider: str = "test_double"
    payment_webhook_secret: str = "test-double-webhook-secret-local-only"
    payment_grace_minutes: int = 10
    # Public web origin for internal hosted payment page links.
    web_base_url: str | None = None
    free_orders_enabled: bool = True  # explicit policy: zero-total orders fulfil server-side
    # 5.6 tickets/check-in
    ticket_signing_keys: str = "k1:local-test-ticket-signing-secret-change-me"
    ticket_signing_current_kid: str = "k1"
    checkin_early_minutes: int = 240
    # 5.7 outbox worker / notification adapters: local capture only until an
    # authorized provider is configured; queued != sent, captured != sent.
    outbox_max_attempts: int = 5
    outbox_backoff_base_seconds: int = 30
    mail_adapter: str = "local"
    # Dev-only: when set (local/test environments only), captured mail
    # incl. one-time tokens is appended as JSON lines so a developer can
    # complete verify/reset flows. Never set in staging/production.
    mail_capture_file: str | None = None
    push_adapter: str = "local"

    @field_validator("environment")
    @classmethod
    def _env(cls, v: str) -> str:
        v = v.lower()
        if v not in {"local", "demo", "test", "staging", "production"}:
            raise ValueError("unknown environment")
        return v

    @model_validator(mode="after")
    def _prod_secret(self):
        if self.environment in {"staging", "production"} and (
            len(self.secret_key) < 32 or "change" in self.secret_key or "local" in self.secret_key
        ):
            raise ValueError("VENTORA_SECRET_KEY must be a real >=32 char secret outside local/demo/test")
        return self

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.trusted_origins.split(",") if o.strip()]

    @property
    def web_origin(self) -> str:
        if self.web_base_url:
            return self.web_base_url.rstrip("/")
        for origin in self.origins:
            if origin.startswith("https://"):
                return origin.rstrip("/")
        return (self.origins[0] if self.origins else "http://localhost:3000").rstrip("/")

    @property
    def secure_cookies(self) -> bool:
        if self.cookie_secure is not None:
            return self.cookie_secure
        return self.environment in {"staging", "production"}

    @property
    def seed_allowed(self) -> bool:
        return self.environment in {"local", "demo", "test"}


@lru_cache
def get_settings() -> Settings:
    return Settings()
