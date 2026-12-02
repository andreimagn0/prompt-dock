from sqlalchemy import create_engine
from sqlalchemy.engine import make_url

from app.core.settings import Settings

DEFAULT_DATABASE_URL = (
    "postgresql+psycopg://promptdock:promptdock@localhost:5432/promptdock"
)


def test_settings_use_development_defaults(monkeypatch) -> None:
    for variable in (
        "APP_NAME",
        "ENVIRONMENT",
        "DATABASE_URL",
        "SECRET_KEY",
        "ALGORITHM",
        "ACCESS_TOKEN_EXPIRE_MINUTES",
    ):
        monkeypatch.delenv(variable, raising=False)

    settings = Settings(_env_file=None)

    assert settings.app_name == "Prompt-Dock API"
    assert settings.environment == "development"
    assert settings.database_url == DEFAULT_DATABASE_URL
    assert settings.algorithm == "HS256"
    assert settings.access_token_expire_minutes == 30
    assert len(settings.secret_key.encode()) >= 32


def test_environment_variables_override_defaults(monkeypatch) -> None:
    monkeypatch.setenv("APP_NAME", "Prompt-Dock Test API")
    monkeypatch.setenv("ENVIRONMENT", "testing")
    monkeypatch.setenv(
        "DATABASE_URL", "postgresql+psycopg://tester:pw@db.example:5433/other"
    )
    monkeypatch.setenv("SECRET_KEY", "test-secret")
    monkeypatch.setenv("ALGORITHM", "HS512")
    monkeypatch.setenv("ACCESS_TOKEN_EXPIRE_MINUTES", "45")

    settings = Settings(_env_file=None)

    assert settings.app_name == "Prompt-Dock Test API"
    assert settings.environment == "testing"
    assert (
        settings.database_url
        == "postgresql+psycopg://tester:pw@db.example:5433/other"
    )
    assert settings.secret_key == "test-secret"
    assert settings.algorithm == "HS512"
    assert settings.access_token_expire_minutes == 45


def test_default_database_url_uses_postgresql_psycopg(monkeypatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)

    url = make_url(Settings(_env_file=None).database_url)

    assert url.drivername == "postgresql+psycopg"
    assert url.get_backend_name() == "postgresql"
    assert url.get_driver_name() == "psycopg"


def test_default_database_url_builds_engine_without_connecting(monkeypatch) -> None:
    """The psycopg driver is installed; create_engine() never opens a connection."""

    monkeypatch.delenv("DATABASE_URL", raising=False)

    engine = create_engine(Settings(_env_file=None).database_url)

    assert engine.dialect.name == "postgresql"
    assert engine.dialect.driver == "psycopg"
    engine.dispose()
