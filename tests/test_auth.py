from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi.testclient import TestClient

from app.core.settings import settings
from app.main import app

API = "/api/v1/auth"
NEW_USER = {"username": "jay", "email": "jay@example.com", "password": "secret123"}
LOGIN = {"identifier": "jay", "password": "secret123"}

def test_register_creates_user(client):
    response = client.post(f"{API}/register", json=NEW_USER)

    assert response.status_code == 201
    body = response.json()
    assert body["username"] == "jay"
    assert body["email"] == "jay@example.com"
    assert "password" not in body
    assert "password_hash" not in body


def test_register_duplicate_username_or_email(client):
    client.post(f"{API}/register", json=NEW_USER)

    same_username = client.post(f"{API}/register", json={**NEW_USER, "email": "other@example.com"})
    same_email = client.post(f"{API}/register", json={**NEW_USER, "username": "other"})

    assert same_username.status_code == 409
    assert same_email.status_code == 409


def test_register_invalid_data(client):
    bad_email = client.post(f"{API}/register", json={**NEW_USER, "email": "not-an-email"})
    bad_username = client.post(f"{API}/register", json={**NEW_USER, "username": "a@b"})

    assert bad_email.status_code == 422
    assert bad_username.status_code == 422


def test_register_password_length(client):
    too_short = client.post(f"{API}/register", json={**NEW_USER, "password": "short12"})
    too_long = client.post(f"{API}/register", json={**NEW_USER, "password": "x" * 129})
    shortest = client.post(f"{API}/register", json={**NEW_USER, "password": "exactly8"})

    assert too_short.status_code == 422
    assert too_short.json()["detail"][0]["loc"] == ["body", "password"]
    assert too_long.status_code == 422
    assert shortest.status_code == 201


@pytest.mark.parametrize("password", ["onlyletters", "12345678"])
def test_register_password_needs_a_letter_and_a_number(client, password):
    response = client.post(f"{API}/register", json={**NEW_USER, "password": password})

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "password"]
    assert password not in response.text


def test_validation_errors_do_not_echo_passwords(client):
    missing_username = client.post(f"{API}/register", json={"email": "a@example.com", "password": "leak-check-123"})
    short_password = client.post(f"{API}/register", json={**NEW_USER, "password": "leak123"})
    missing_identifier = client.post(f"{API}/login", json={"password": "leak-check-456"})

    for response in (missing_username, short_password, missing_identifier):
        assert response.status_code == 422
        assert "input" not in response.json()["detail"][0]
        assert response.json()["detail"][0]["msg"]
    assert "leak-check-123" not in missing_username.text
    assert "leak123" not in short_password.text
    assert "leak-check-456" not in missing_identifier.text


def test_login_with_username_or_email(client):
    client.post(f"{API}/register", json=NEW_USER)

    by_username = client.post(f"{API}/login", json={"identifier": "jay", "password": "secret123"})
    by_email = client.post(f"{API}/login", json={"identifier": "jay@example.com", "password": "secret123"})

    assert by_username.status_code == 200
    assert by_email.status_code == 200
    assert by_username.cookies["access_token"]
    assert "access_token" not in by_username.json()


def test_login_wrong_password(client):
    client.post(f"{API}/register", json=NEW_USER)

    response = client.post(f"{API}/login", json={"identifier": "jay", "password": "wrong"})

    assert response.status_code == 401


def test_login_unknown_user(client):
    response = client.post(f"{API}/login", json={"identifier": "nobody", "password": "secret123"})

    assert response.status_code == 401


def test_login_sets_httponly_cookie(client):
    client.post(f"{API}/register", json=NEW_USER)

    response = client.post(f"{API}/login", json=LOGIN)

    cookie = response.headers["set-cookie"]
    assert "access_token=" in cookie
    assert "HttpOnly" in cookie


def test_cookie_logs_user_in(client):
    client.post(f"{API}/register", json=NEW_USER)
    client.post(f"{API}/login", json=LOGIN)

    response = client.get("/api/v1/users/me")

    assert response.status_code == 200
    assert response.json()["username"] == "jay"


def test_logout_clears_cookie(client):
    client.post(f"{API}/register", json=NEW_USER)
    client.post(f"{API}/login", json=LOGIN)

    assert client.post(f"{API}/logout").status_code == 204
    assert client.get("/api/v1/users/me").status_code == 401

def test_login_locks_after_five_wrong_passwords(client):
    client.post(f"{API}/register", json={"username": "jay", "email": "jay@example.com", "password": "secret123"})
    for _ in range(5):
        assert client.post(f"{API}/login", json={"identifier": "jay", "password": "wrong"}).status_code == 401

    blocked = client.post(f"{API}/login", json={"identifier": "jay", "password": "secret123"})
    assert blocked.status_code == 429


def test_lockout_does_not_block_other_ip_addresses(client):
    client.post(f"{API}/register", json={"username": "jay", "email": "jay@example.com", "password": "secret123"})
    for _ in range(5):
        client.post(f"{API}/login", json={"identifier": "jay", "password": "wrong"})

    # the real owner, on a different network, can still log in
    other_network = TestClient(app, client=("10.0.0.2", 50000))
    allowed = other_network.post(f"{API}/login", json={"identifier": "jay", "password": "secret123"})
    assert allowed.status_code == 200


def old_token(user_id: int, minutes_left: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=minutes_left)
    return jwt.encode({"sub": str(user_id), "exp": expire}, settings.secret_key, algorithm=settings.algorithm)


def test_fresh_login_cookie_is_not_renewed(client):
    client.post(f"{API}/register", json=NEW_USER)
    client.post(f"{API}/login", json=LOGIN)

    response = client.get("/api/v1/users/me")

    assert "set-cookie" not in response.headers


def test_old_login_cookie_is_renewed(client):
    user_id = client.post(f"{API}/register", json=NEW_USER).json()["id"]
    client.cookies.set("access_token", old_token(user_id, minutes_left=5))

    response = client.get("/api/v1/users/me")

    assert response.status_code == 200
    assert "access_token=" in response.headers["set-cookie"]
    assert "HttpOnly" in response.headers["set-cookie"]


def test_bearer_token_does_not_get_a_cookie(client):
    user_id = client.post(f"{API}/register", json=NEW_USER).json()["id"]
    headers = {"Authorization": f"Bearer {old_token(user_id, minutes_left=5)}"}

    response = client.get("/api/v1/users/me", headers=headers)

    assert response.status_code == 200
    assert "set-cookie" not in response.headers


def test_expired_login_cookie_is_rejected(client):
    user_id = client.post(f"{API}/register", json=NEW_USER).json()["id"]
    client.cookies.set("access_token", old_token(user_id, minutes_left=-1))

    assert client.get("/api/v1/users/me").status_code == 401


def test_token_without_expiry_is_rejected(client):
    user_id = client.post(f"{API}/register", json=NEW_USER).json()["id"]
    forever = jwt.encode({"sub": str(user_id)}, settings.secret_key, algorithm=settings.algorithm)
    client.cookies.set("access_token", forever)

    assert client.get("/api/v1/users/me").status_code == 401


def test_deleting_account_with_old_cookie_still_logs_out(client):
    user_id = client.post(f"{API}/register", json=NEW_USER).json()["id"]
    client.cookies.set("access_token", old_token(user_id, minutes_left=5))

    response = client.delete("/api/v1/users/me")

    cookies = response.headers.get_list("set-cookie")
    assert response.status_code == 200
    assert len(cookies) == 2
    assert cookies[-1].startswith('access_token=""')
    assert "Max-Age=0" in cookies[-1]


def test_background_notification_checks_do_not_renew_login(client):
    # The navbar bell checks every 30 seconds; if that renewed the cookie,
    # a tab left open would never time out
    user_id = client.post(f"{API}/register", json=NEW_USER).json()["id"]
    client.cookies.set("access_token", old_token(user_id, minutes_left=5))

    for path in ("/api/v1/notifications", "/api/v1/notifications/unread-count"):
        response = client.get(path)
        assert response.status_code == 200
        assert "set-cookie" not in response.headers

    # a real action still keeps an active user logged in
    assert "access_token=" in client.put("/api/v1/notifications/read-all").headers["set-cookie"]
