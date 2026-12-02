from fastapi.testclient import TestClient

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
