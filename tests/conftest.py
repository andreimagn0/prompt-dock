import os

# TestClient sends "Host: testserver". Settings are read when app.main is
# imported, so the trusted host list must be set before that import.
os.environ["ALLOWED_HOSTS"] = "testserver,localhost,127.0.0.1"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, get_db
from app.main import app
from app.routes.auth import failed_logins


@pytest.fixture
def sessions(tmp_path):
    """Session factory for a fresh, empty database for each test."""
    engine = create_engine(f"sqlite:///{tmp_path / 'test.db'}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    yield sessionmaker(bind=engine)
    engine.dispose()


@pytest.fixture
def client(sessions):
    """Test client where each request gets its own session, like the real app."""

    def get_test_db():
        db = sessions()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = get_test_db
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def db(sessions):
    """A separate session for checking what the requests stored."""
    with sessions() as session:
        yield session


@pytest.fixture
def token(client):
    """Register a user and return their login token."""
    client.post("/api/v1/auth/register", json={"username": "jay", "email": "jay@example.com", "password": "secret123"})
    response = client.post("/api/v1/auth/login", json={"identifier": "jay", "password": "secret123"})
    return response.cookies["access_token"]


@pytest.fixture
def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(autouse=True)
def reset_login_limit():
    """Each test starts with no failed logins recorded."""
    failed_logins.clear()