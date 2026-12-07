from collections.abc import Generator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from app.api.v1.routes import api_router
from app.core.auth import create_access_token
from app.core.database import Base, get_db
from app.models import Category, Notification, Skill, User


def auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


@pytest.fixture
def session(tmp_path) -> Generator[Session, None, None]:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'notifications.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    test_session = sessionmaker(bind=engine)()

    yield test_session

    test_session.close()
    engine.dispose()


@pytest.fixture
def client(session: Session) -> TestClient:
    app = FastAPI()
    app.include_router(api_router)
    app.dependency_overrides[get_db] = lambda: session

    yield TestClient(app)

    app.dependency_overrides.clear()


def make_user(session: Session, username: str) -> User:
    user = User(
        username=username,
        email=f"{username}@example.com",
        password_hash="hashed",
    )
    session.add(user)
    session.commit()
    session.refresh(user)
    return user


def make_skill(session: Session, owner: User) -> Skill:
    category = Category(name="Writing")
    session.add(category)
    session.commit()
    session.refresh(category)

    skill = Skill(
        title="Test skill",
        description="A skill used for notification tests",
        content="Test prompt",
        user_id=owner.id,
        category_id=category.id,
        is_public=True,
    )
    session.add(skill)
    session.commit()
    session.refresh(skill)
    return skill


def test_comment_creates_notification(
    client: TestClient,
    session: Session,
) -> None:
    owner = make_user(session, "owner")
    actor = make_user(session, "actor")
    skill = make_skill(session, owner)

    response = client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "Great skill"},
        headers=auth(actor),
    )

    assert response.status_code == 201

    notifications = client.get(
        "/notifications",
        headers=auth(owner),
    )

    assert notifications.status_code == 200
    body = notifications.json()

    assert len(body) == 1
    assert body[0]["event_type"] == "comment"
    assert body[0]["actor"]["username"] == "actor"
    assert body[0]["target_skill_id"] == skill.id
    assert body[0]["is_read"] is False


def test_rating_update_does_not_duplicate_notification(
    client: TestClient,
    session: Session,
) -> None:
    owner = make_user(session, "owner")
    actor = make_user(session, "actor")
    skill = make_skill(session, owner)

    first = client.put(
        f"/community/skills/{skill.id}/rating",
        json={"value": 4},
        headers=auth(actor),
    )
    second = client.put(
        f"/community/skills/{skill.id}/rating",
        json={"value": 5},
        headers=auth(actor),
    )

    assert first.status_code == 200
    assert second.status_code == 200

    notifications = client.get(
        "/notifications",
        headers=auth(owner),
    ).json()

    rating_notifications = [
        notification
        for notification in notifications
        if notification["event_type"] == "rating"
    ]

    assert len(rating_notifications) == 1


def test_fork_creates_notification(
    client: TestClient,
    session: Session,
) -> None:
    owner = make_user(session, "owner")
    actor = make_user(session, "actor")
    skill = make_skill(session, owner)

    response = client.post(
        "/community/forks",
        json={"original_skill_id": skill.id},
        headers=auth(actor),
    )

    assert response.status_code == 201

    notifications = client.get(
        "/notifications",
        headers=auth(owner),
    ).json()

    assert len(notifications) == 1
    assert notifications[0]["event_type"] == "fork"
    assert notifications[0]["target_skill_id"] == skill.id


def test_user_does_not_receive_notification_for_own_action(
    client: TestClient,
    session: Session,
) -> None:
    owner = make_user(session, "owner")
    skill = make_skill(session, owner)

    response = client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "Comment on my own skill"},
        headers=auth(owner),
    )

    assert response.status_code == 201

    notifications = client.get(
        "/notifications",
        headers=auth(owner),
    )

    assert notifications.status_code == 200
    assert notifications.json() == []


def test_mark_notification_read_and_update_unread_count(
    client: TestClient,
    session: Session,
) -> None:
    owner = make_user(session, "owner")
    actor = make_user(session, "actor")
    skill = make_skill(session, owner)

    client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "Great skill"},
        headers=auth(actor),
    )

    notifications = client.get(
        "/notifications",
        headers=auth(owner),
    ).json()

    notification_id = notifications[0]["id"]

    count_before = client.get(
        "/notifications/unread-count",
        headers=auth(owner),
    )

    assert count_before.status_code == 200
    assert count_before.json()["unread_count"] == 1

    marked = client.put(
        f"/notifications/{notification_id}/read",
        headers=auth(owner),
    )

    assert marked.status_code == 200
    assert marked.json()["is_read"] is True
    assert marked.json()["read_at"] is not None

    count_after = client.get(
        "/notifications/unread-count",
        headers=auth(owner),
    )

    assert count_after.json()["unread_count"] == 0


def test_user_cannot_access_another_users_notification(
    client: TestClient,
    session: Session,
) -> None:
    owner = make_user(session, "owner")
    actor = make_user(session, "actor")
    outsider = make_user(session, "outsider")
    skill = make_skill(session, owner)

    client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "Great skill"},
        headers=auth(actor),
    )

    notification = session.scalar(select(Notification))
    assert notification is not None

    response = client.put(
        f"/notifications/{notification.id}/read",
        headers=auth(outsider),
    )

    assert response.status_code == 404


def test_mark_all_notifications_read(
    client: TestClient,
    session: Session,
) -> None:
    owner = make_user(session, "owner")
    actor = make_user(session, "actor")
    skill = make_skill(session, owner)

    client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "First"},
        headers=auth(actor),
    )
    client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "Second"},
        headers=auth(actor),
    )

    response = client.put(
        "/notifications/read-all",
        headers=auth(owner),
    )

    assert response.status_code == 204

    count = client.get(
        "/notifications/unread-count",
        headers=auth(owner),
    )

    assert count.json()["unread_count"] == 0


def test_notification_can_be_deleted_only_by_owner(
    client: TestClient,
    session: Session,
) -> None:
    owner = make_user(session, "owner")
    actor = make_user(session, "actor")
    outsider = make_user(session, "outsider")
    skill = make_skill(session, owner)

    client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "Great skill"},
        headers=auth(actor),
    )

    notification = session.scalar(select(Notification))
    assert notification is not None

    forbidden = client.delete(
        f"/notifications/{notification.id}",
        headers=auth(outsider),
    )

    assert forbidden.status_code == 404

    deleted = client.delete(
        f"/notifications/{notification.id}",
        headers=auth(owner),
    )

    assert deleted.status_code == 204

    remaining = client.get(
        "/notifications",
        headers=auth(owner),
    )

    assert remaining.json() == []

def test_clear_all_removes_only_your_notifications(
    client: TestClient,
    session: Session,
) -> None:
    owner = make_user(session, "owner")
    actor = make_user(session, "actor")
    owner_skill = make_skill(session, owner)
    actor_skill = Skill(
        title="Actor skill",
        description="Another skill",
        content="Another prompt",
        user_id=actor.id,
        category_id=owner_skill.category_id,
        is_public=True,
    )
    session.add(actor_skill)
    session.commit()

    for content in ("First", "Second"):
        client.post(
            f"/community/skills/{owner_skill.id}/comments",
            json={"content": content},
            headers=auth(actor),
        )
    client.post(
        f"/community/skills/{actor_skill.id}/comments",
        json={"content": "Back at you"},
        headers=auth(owner),
    )

    cleared = client.delete("/notifications", headers=auth(owner))

    assert cleared.status_code == 204
    assert client.get("/notifications", headers=auth(owner)).json() == []
    assert len(client.get("/notifications", headers=auth(actor)).json()) == 1
