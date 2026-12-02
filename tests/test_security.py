import logging

import pytest
from pydantic import ValidationError

from app.core.security_headers import SECURITY_HEADERS
from app.core.settings import DEV_SECRET_KEY, Settings

API = "/api/v1"
STRONG_SECRET = "x" * 48


@pytest.fixture
def clean_env(monkeypatch):
    """Remove settings variables so each test controls its own values."""
    for variable in (
        "ENVIRONMENT",
        "SECRET_KEY",
        "ALLOWED_ORIGINS",
        "ALLOWED_HOSTS",
        "COOKIE_SECURE",
        "DATABASE_URL",
    ):
        monkeypatch.delenv(variable, raising=False)
    return monkeypatch


# Settings validation


def test_development_allows_the_local_default_secret(clean_env) -> None:
    settings = Settings(_env_file=None)

    assert settings.secret_key == DEV_SECRET_KEY
    assert settings.is_local
    assert settings.secure_cookies is False


@pytest.mark.parametrize(
    "secret",
    [DEV_SECRET_KEY, "replace-with-a-long-random-secret", "too-short"],
)
def test_production_rejects_weak_or_placeholder_secrets(clean_env, secret) -> None:
    clean_env.setenv("ENVIRONMENT", "production")
    clean_env.setenv("SECRET_KEY", secret)

    with pytest.raises(ValidationError, match="SECRET_KEY"):
        Settings(_env_file=None)


def test_production_rejects_missing_secret(clean_env) -> None:
    clean_env.setenv("ENVIRONMENT", "production")

    with pytest.raises(ValidationError, match="SECRET_KEY"):
        Settings(_env_file=None)


def test_unknown_environment_is_treated_as_deployed(clean_env) -> None:
    clean_env.setenv("ENVIRONMENT", "staging")

    with pytest.raises(ValidationError, match="SECRET_KEY"):
        Settings(_env_file=None)


def test_production_accepts_strong_secret_and_uses_secure_cookies(clean_env) -> None:
    clean_env.setenv("ENVIRONMENT", "Production")
    clean_env.setenv("SECRET_KEY", STRONG_SECRET)
    clean_env.setenv("ALLOWED_HOSTS", "promptdock.example.com")

    settings = Settings(_env_file=None)

    assert settings.environment == "production"
    assert settings.secure_cookies is True
    assert settings.trusted_hosts == ["promptdock.example.com"]


def test_validation_errors_do_not_echo_secret_values(clean_env) -> None:
    clean_env.setenv("ENVIRONMENT", "production")
    clean_env.setenv("SECRET_KEY", "short-but-private-value")
    clean_env.setenv("DATABASE_URL", "postgresql+psycopg://u:db-password-123@db/x")

    with pytest.raises(ValidationError) as error:
        Settings(_env_file=None)

    message = str(error.value)
    assert "short-but-private-value" not in message
    assert "db-password-123" not in message


def test_settings_repr_hides_secrets(clean_env) -> None:
    clean_env.setenv("SECRET_KEY", "private-signing-key-value-0123456789")
    clean_env.setenv("DATABASE_URL", "postgresql+psycopg://u:db-password-123@db/x")

    text = repr(Settings(_env_file=None))

    assert "private-signing-key-value" not in text
    assert "db-password-123" not in text


def test_wildcard_cors_origin_is_rejected(clean_env) -> None:
    clean_env.setenv("ALLOWED_ORIGINS", "http://localhost:3000, *")

    with pytest.raises(ValidationError, match="ALLOWED_ORIGINS"):
        Settings(_env_file=None)


def test_wildcard_host_is_rejected_outside_development(clean_env) -> None:
    clean_env.setenv("ENVIRONMENT", "production")
    clean_env.setenv("SECRET_KEY", STRONG_SECRET)
    clean_env.setenv("ALLOWED_HOSTS", "*")

    with pytest.raises(ValidationError, match="ALLOWED_HOSTS"):
        Settings(_env_file=None)


def test_origin_and_host_lists_are_parsed(clean_env) -> None:
    clean_env.setenv("ALLOWED_ORIGINS", " https://localhost , http://localhost:3000 ,")
    clean_env.setenv("ALLOWED_HOSTS", "localhost, example.com")

    settings = Settings(_env_file=None)

    assert settings.cors_origins == ["https://localhost", "http://localhost:3000"]
    assert settings.trusted_hosts == ["localhost", "example.com"]


def test_cookie_secure_can_be_set_explicitly(clean_env) -> None:
    clean_env.setenv("COOKIE_SECURE", "true")

    assert Settings(_env_file=None).secure_cookies is True


# HTTP behaviour of the running app


def test_responses_include_security_headers(client) -> None:
    response = client.get(f"{API}/categories")

    assert response.status_code == 200
    for name, value in SECURITY_HEADERS.items():
        assert response.headers[name] == value


def test_error_responses_include_security_headers(client) -> None:
    response = client.get(f"{API}/users/me")

    assert response.status_code == 401
    assert response.headers["X-Frame-Options"] == "DENY"


def test_untrusted_host_is_rejected(client) -> None:
    response = client.get(f"{API}/categories", headers={"Host": "evil.example.com"})

    assert response.status_code == 400
    assert response.headers["X-Content-Type-Options"] == "nosniff"


def test_cors_allows_configured_origin(client) -> None:
    response = client.options(
        f"{API}/categories",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert response.headers["access-control-allow-credentials"] == "true"


def test_cors_does_not_allow_unknown_origin(client) -> None:
    response = client.get(
        f"{API}/categories", headers={"Origin": "https://evil.example.com"}
    )

    assert "access-control-allow-origin" not in response.headers


def test_protected_route_requires_authentication(client) -> None:
    assert client.get(f"{API}/users/me").status_code == 401


def test_logs_do_not_contain_passwords_or_tokens(client, caplog) -> None:
    password = "very-secret-password-42"
    client.post(
        f"{API}/auth/register",
        json={"username": "logcheck", "email": "log@example.com", "password": password},
    )

    with caplog.at_level(logging.DEBUG):
        response = client.post(
            f"{API}/auth/login",
            json={"identifier": "logcheck", "password": password},
        )
        token = response.cookies["access_token"]
        client.get(f"{API}/users/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 200
    assert password not in caplog.text
    assert token not in caplog.text
