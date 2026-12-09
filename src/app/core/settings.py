"""Application configuration loaded from environment variables."""

from functools import lru_cache

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Environments where the local-only defaults below are allowed. Any other
# value (for example "production" or "staging") is treated as deployed and
# must provide a strong SECRET_KEY.
LOCAL_ENVIRONMENTS = frozenset({"development", "dev", "local", "test", "testing"})

# Local development only. Rejected outside LOCAL_ENVIRONMENTS.
DEV_SECRET_KEY = "dev-only-change-me-not-for-production-use"

# Known placeholder values that must never sign tokens in a deployed environment.
PLACEHOLDER_SECRET_KEYS = frozenset(
    {
        DEV_SECRET_KEY,
        "replace-with-a-long-random-secret",
        "change-me",
        "changeme",
        "secret",
    }
)

# HS256 needs a key of at least 32 bytes.
MIN_SECRET_KEY_BYTES = 32


def _split_csv(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


class Settings(BaseSettings):
    """Shared application settings.

    Values are loaded from a root-level ``.env`` file when it exists. Real
    environment variables take precedence over values in that file, and the
    defaults below keep local development runnable before a ``.env`` file is
    created. Outside development the defaults are not accepted for secrets.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        # Never echo submitted values (secrets, database URLs) in validation
        # errors, which end up in startup logs.
        hide_input_in_errors=True,
    )

    app_name: str = "Prompt-Dock API"
    environment: str = "development"
    # Local development credentials only; set DATABASE_URL for any shared or
    # deployed environment.
    database_url: str = Field(
        default="postgresql+psycopg://promptdock:promptdock@localhost:5432/promptdock",
        repr=False,
    )
    # Local development only; production requires a long random SECRET_KEY.
    secret_key: str = Field(default=DEV_SECRET_KEY, repr=False)
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    # Comma-separated browser origins allowed to call the API with cookies.
    allowed_origins: str = "http://localhost:3000"
    # Comma-separated Host header values the API answers to.
    allowed_hosts: str = "localhost,127.0.0.1"
    # Mark the login cookie Secure. Unset means: Secure everywhere except
    # local environments, where the API may run over plain http://localhost.
    cookie_secure: bool | None = None

    email_notifications_enabled: bool = False

    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_username: str | None = None
    smtp_password: str | None = Field(default=None, repr=False)
    smtp_starttls: bool = False

    email_from: str = "notifications@promptdock.local"

    site_url: str = "http://localhost:3000"

    @field_validator("environment")
    @classmethod
    def _normalize_environment(cls, value: str) -> str:
        return value.strip().lower()

    @property
    def is_local(self) -> bool:
        return self.environment in LOCAL_ENVIRONMENTS

    @property
    def cors_origins(self) -> list[str]:
        return _split_csv(self.allowed_origins)

    @property
    def trusted_hosts(self) -> list[str]:
        return _split_csv(self.allowed_hosts)

    @property
    def secure_cookies(self) -> bool:
        if self.cookie_secure is not None:
            return self.cookie_secure
        return not self.is_local

    @model_validator(mode="after")
    def _check_security(self) -> "Settings":
        # Error messages name the setting but never include its value.
        if "*" in self.cors_origins:
            raise ValueError(
                "ALLOWED_ORIGINS cannot contain '*' because the API allows "
                "credentials. List each allowed origin explicitly."
            )
        if not self.trusted_hosts:
            raise ValueError("ALLOWED_HOSTS must list at least one host.")

        if self.is_local:
            return self

        if "*" in self.trusted_hosts:
            raise ValueError(
                "ALLOWED_HOSTS cannot be '*' outside development. "
                "List the domain names the API is served on."
            )
        if (
            self.secret_key in PLACEHOLDER_SECRET_KEYS
            or len(self.secret_key.encode()) < MIN_SECRET_KEY_BYTES
        ):
            raise ValueError(
                f"SECRET_KEY must be a random value of at least "
                f"{MIN_SECRET_KEY_BYTES} bytes when ENVIRONMENT is "
                f"'{self.environment}'. Generate one with: "
                "python -c \"import secrets; print(secrets.token_urlsafe(48))\""
            )
        return self


@lru_cache
def get_settings() -> Settings:
    """Return one cached settings instance for the application."""

    return Settings()


settings = get_settings()
