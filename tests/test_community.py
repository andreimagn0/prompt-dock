from collections.abc import Generator
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.api.v1.routes import api_router
from app.core.auth import create_access_token
from app.core.database import Base, get_db
from app.core.settings import settings
from app.models import (
    Category,
    Comment,
    Fork,
    Rating,
    SavedSkill,
    Skill,
    SkillVersion,
    Tag,
    User,
)
from app.repository import community as community_repository
from app.repository.community import CommunityRepository


@pytest.fixture
def session(tmp_path) -> Generator[Session, None, None]:
    temp_engine = create_engine(
        f"sqlite:///{tmp_path / 'community_test.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(temp_engine)
    test_session = sessionmaker(bind=temp_engine)()
    yield test_session
    test_session.close()
    temp_engine.dispose()


@pytest.fixture
def client(session: Session) -> TestClient:
    app = FastAPI()
    app.include_router(api_router)
    app.dependency_overrides[get_db] = lambda: session
    yield TestClient(app)
    app.dependency_overrides.clear()


def make_user(session: Session, username: str = "andrei") -> User:
    user = User(
        username=username,
        email=f"{username}@example.com",
        password_hash="hashed",
    )
    session.add(user)
    session.commit()
    return user


def make_category(session: Session) -> Category:
    category = Category(name="Writing")
    session.add(category)
    session.commit()
    return category


def make_skill(
    session: Session, user: User, category: Category, is_public: bool = True
) -> Skill:
    skill = Skill(
        title="Summarize",
        description="Summarizes text",
        content="Prompt text",
        user_id=user.id,
        category_id=category.id,
        is_public=is_public,
    )
    session.add(skill)
    session.commit()
    return skill


def auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def test_list_comments_for_skill(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.get(f"/community/skills/{skill.id}/comments")

    assert response.status_code == 200
    assert response.json() == []


def test_create_comment_requires_login(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "Helpful skill!"},
    )

    assert response.status_code == 401


def test_create_and_delete_comment(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    created = client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "Helpful skill!"},
        headers=auth(user),
    )

    assert created.status_code == 201
    comment_id = created.json()["id"]
    assert created.json()["content"] == "Helpful skill!"

    deleted = client.delete(
        f"/community/comments/{comment_id}", headers=auth(user)
    )
    assert deleted.status_code == 204


def test_comment_cannot_be_updated_by_another_user(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session))

    created = client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "Original comment"},
        headers=auth(owner),
    )
    comment_id = created.json()["id"]

    response = client.put(
        f"/community/comments/{comment_id}",
        json={"content": "Changed comment"},
        headers=auth(other),
    )

    assert response.status_code == 403


def test_rate_skill(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, make_user(session, "bob"), make_category(session))

    response = client.put(
        f"/community/skills/{skill.id}/rating",
        json={"value": 5},
        headers=auth(user),
    )

    assert response.status_code == 200
    assert response.json()["value"] == 5


def test_rating_out_of_range_is_rejected(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.put(
        f"/community/skills/{skill.id}/rating",
        json={"value": 6},
        headers=auth(user),
    )

    assert response.status_code == 422


def test_save_and_unsave_skill(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    saved = client.post(
        f"/community/skills/{skill.id}/save", headers=auth(user)
    )
    assert saved.status_code == 201
    assert saved.json()["skill_id"] == skill.id

    duplicate = client.post(
        f"/community/skills/{skill.id}/save", headers=auth(user)
    )
    assert duplicate.status_code == 409

    unsaved = client.delete(
        f"/community/skills/{skill.id}/save", headers=auth(user)
    )
    assert unsaved.status_code == 204

def test_cannot_save_another_users_private_skill(
        client: TestClient, session: Session
) -> None: 
    owner = make_user(session)
    other = make_user(session, "bob")
    skill = make_skill(session, owner, make_category(session), is_public=False)

    response = client.post(
        f"/community/skills/{skill.id}/save", headers=auth(other)
    )

    assert response.status_code == 404

def test_saved_skill_hidden_after_it_becomes_private(
    client: TestClient, session: Session
) -> None: 
    owner = make_user(session)
    other = make_user(session, "bob")
    skill = make_skill(session, owner, make_category(session))
    client.post(
        f"/community/skills/{skill.id}/save", headers=auth(other)
    )

    skill.is_public = False
    session.commit()

    response = client.get("/community/saved-skills", headers=auth(other))

    assert response.status_code == 200
    assert response.json() == []


def test_skill_shows_average_rating(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session))

    client.put(
        f"/community/skills/{skill.id}/rating",
        json={"value": 4},
        headers=auth(make_user(session, "jay")),
    )
    client.put(
        f"/community/skills/{skill.id}/rating", json={"value": 5}, headers=auth(other)
    )

    response = client.get(f"/skills/{skill.id}")

    assert response.json()["average_rating"] == 4.5


def test_create_and_list_skill_version(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    created = client.post(
        f"/community/skills/{skill.id}/versions",
        json={
            "version_number": 2,
            "title": "Summarize v2",
            "description": "Improved summary",
            "content": "Updated prompt",
        },
        headers=auth(user),
    )

    assert created.status_code == 201
    assert created.json()["version_number"] == 2

    listed = client.get(f"/community/skills/{skill.id}/versions")
    assert listed.status_code == 200
    assert len(listed.json()) == 1


def test_non_owner_cannot_create_skill_version(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session))

    response = client.post(
        f"/community/skills/{skill.id}/versions",
        json={"version_number": 2, "title": "Unauthorized version"},
        headers=auth(other),
    )

    assert response.status_code == 403


def test_private_skill_versions_are_hidden_from_unauthorized_visitors(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "private-owner")
    visitor = make_user(session, "private-visitor")
    skill = make_skill(session, owner, make_category(session), is_public=False)

    hidden = client.get(f"/community/skills/{skill.id}/versions")
    hidden_as_other = client.get(
        f"/community/skills/{skill.id}/versions", headers=auth(visitor)
    )
    visible_to_owner = client.get(
        f"/community/skills/{skill.id}/versions", headers=auth(owner)
    )

    assert hidden.status_code == 404
    assert hidden_as_other.status_code == 404
    assert visible_to_owner.status_code == 200


def test_linking_fork_of_another_users_private_skill_is_not_found(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    category = make_category(session)
    original = make_skill(session, owner, category, is_public=False)
    forked = make_skill(session, other, category)

    response = client.post(
        "/community/forks",
        json={
            "original_skill_id": original.id,
            "forked_skill_id": forked.id,
        },
        headers=auth(other),
    )

    # same as GET /skills/{id}: someone else's private skill looks missing
    assert response.status_code == 404

# deleting an account tests: 

def test_delete_account_with_comments_ratings_and_saves(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session))

    client.post(
        f"/community/skills/{skill.id}/comments", 
        json={"content": "Nice"}, 
        headers=auth(other)
    )

    rated = client.put(
        f"/community/skills/{skill.id}/rating",
        json={"value": 5},
        headers=auth(other)
    )
    assert rated.status_code == 200

    client.post(
        f"/community/skills/{skill.id}/save", 
        headers=auth(other)
    )

    response = client.delete("/users/me", headers=auth(other))

    assert response.status_code == 200
    assert client.get(f"/community/skills/{skill.id}/comments").json() == []


def test_delete_account_whose_skill_was_forked(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    category = make_category(session)
    original = make_skill(session, owner, category)
    forked = make_skill(session, other, category)

    linked = client.post(
        "/community/forks",
        json={"original_skill_id":
        original.id, "forked_skill_id":
        forked.id}, headers=auth(other)
    )
    assert linked.status_code == 201

    assert client.delete("/users/me", headers=auth(owner)).status_code == 200
    assert client.delete("/users/me", headers=auth(other)).status_code == 200

# fork tests

def count(session: Session, model) -> int:
    return session.scalar(select(func.count()).select_from(model))


def fork(client: TestClient, user: User, original_skill_id: int):
    return client.post(
        "/community/forks",
        json={"original_skill_id": original_skill_id},
        headers=auth(user),
    )


def test_fork_creates_copy_owned_by_current_user(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session))

    response = fork(client, other, original.id)

    assert response.status_code == 201
    body = response.json()
    assert body["original_skill_id"] == original.id
    assert body["user_id"] == other.id
    assert body["forked_skill_id"] != original.id

    copy = session.get(Skill, body["forked_skill_id"])
    assert copy.user_id == other.id
    assert copy.title == "Summarize (Fork)"
    assert copy.description == original.description
    assert copy.content == original.content
    assert copy.category_id == original.category_id
    assert copy.is_public is True
    assert copy.current_version == 1
    assert copy.parent_skill_id == original.id

    record = session.get(Fork, body["id"])
    assert record.original_skill_id == original.id
    assert record.forked_skill_id == copy.id

    # the original is untouched
    assert session.get(Skill, original.id).user_id == owner.id


def test_fork_copy_is_readable_through_skill_api(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session))

    forked_id = fork(client, other, original.id).json()["forked_skill_id"]
    response = client.get(f"/skills/{forked_id}")

    assert response.status_code == 200
    assert response.json()["parent_skill_id"] == original.id
    assert response.json()["user_id"] == other.id
    assert response.json()["average_rating"] is None


def test_fork_copies_tags_without_moving_them(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session))
    original.tags = [Tag(name="email"), Tag(name="writing")]
    session.commit()

    forked_id = fork(client, other, original.id).json()["forked_skill_id"]
    response = client.get(f"/skills/{forked_id}")

    assert response.json()["tags"] == ["email", "writing"]
    assert client.get(f"/skills/{original.id}").json()["tags"] == ["email", "writing"]
    # both skills share the same two tag rows
    assert count(session, Tag) == 2


def test_fork_does_not_copy_ratings_saves_comments_or_versions(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session))
    session.add_all(
        [
            Rating(skill_id=original.id, user_id=owner.id, value=5),
            Rating(skill_id=original.id, user_id=other.id, value=3),
            SavedSkill(skill_id=original.id, user_id=other.id),
            Comment(skill_id=original.id, user_id=other.id, content="Nice"),
            SkillVersion(
                skill_id=original.id,
                version_number=1,
                title="v1",
                created_by=owner.id,
            ),
        ]
    )
    session.commit()

    forked_id = fork(client, other, original.id).json()["forked_skill_id"]

    for model in (Rating, SavedSkill, Comment, SkillVersion):
        statement = select(func.count()).select_from(model).where(
            model.skill_id == forked_id
        )
        assert session.scalar(statement) == 0
    assert len(session.get(Skill, original.id).ratings) == 2


def test_fork_requires_login(client: TestClient, session: Session) -> None:
    owner = make_user(session)
    original = make_skill(session, owner, make_category(session))

    response = client.post(
        "/community/forks", json={"original_skill_id": original.id}
    )

    assert response.status_code == 401
    assert count(session, Skill) == 1


def test_fork_with_invalid_token_is_unauthorized(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session)
    original = make_skill(session, owner, make_category(session))

    response = client.post(
        "/community/forks",
        json={"original_skill_id": original.id},
        headers={"Authorization": "Bearer not-a-real-token"},
    )

    assert response.status_code == 401


def test_fork_missing_skill_is_not_found(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)

    response = fork(client, user, 999)

    assert response.status_code == 404
    assert count(session, Skill) == 0
    assert count(session, Fork) == 0


def test_fork_another_users_private_skill_is_not_found(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session), is_public=False)

    response = fork(client, other, original.id)

    assert response.status_code == 404
    assert count(session, Skill) == 1
    assert count(session, Fork) == 0


def test_owner_can_fork_own_private_skill_and_copy_stays_private(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session)
    original = make_skill(session, owner, make_category(session), is_public=False)

    response = fork(client, owner, original.id)

    assert response.status_code == 201
    copy = session.get(Skill, response.json()["forked_skill_id"])
    assert copy.user_id == owner.id
    assert copy.is_public is False


def test_same_skill_can_be_forked_more_than_once(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session))

    first = fork(client, other, original.id)
    second = fork(client, other, original.id)

    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["forked_skill_id"] != second.json()["forked_skill_id"]
    assert count(session, Fork) == 2


def test_fork_of_a_fork_points_at_its_direct_parent(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session))
    first_id = fork(client, other, original.id).json()["forked_skill_id"]

    response = fork(client, owner, first_id)

    assert response.status_code == 201
    copy = session.get(Skill, response.json()["forked_skill_id"])
    assert copy.parent_skill_id == first_id


def test_fork_title_is_trimmed_to_fit(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session)
    original = make_skill(session, owner, make_category(session))
    original.title = "x" * 100
    session.commit()

    response = fork(client, owner, original.id)

    copy = session.get(Skill, response.json()["forked_skill_id"])
    assert copy.title == "x" * 93 + " (Fork)"


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"original_skill_id": 0},
        {"original_skill_id": -1},
        {"original_skill_id": "abc"},
        {"original_skill_id": 1, "forked_skill_id": 0},
        {"original_skill_id": 1, "forked_skill_id": 1},
    ],
)
def test_invalid_fork_request_is_rejected(
    client: TestClient, session: Session, payload: dict
) -> None:
    user = make_user(session)
    make_skill(session, user, make_category(session))

    response = client.post("/community/forks", json=payload, headers=auth(user))

    assert response.status_code == 422
    assert count(session, Fork) == 0


def test_failed_fork_leaves_no_partial_copy(
    client: TestClient, session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner = make_user(session)
    original = make_skill(session, owner, make_category(session))

    # make the fork record point at a user that doesn't exist so the
    # commit fails after the copied skill has been flushed
    def broken_fork(**fields):
        return Fork(**{**fields, "user_id": 999_999})

    monkeypatch.setattr(community_repository, "Fork", broken_fork)

    response = fork(client, owner, original.id)

    assert response.status_code == 409
    assert count(session, Skill) == 1
    assert count(session, Fork) == 0


def test_link_existing_skill_as_fork(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    category = make_category(session)
    original = make_skill(session, owner, category)
    copy = make_skill(session, other, category)

    response = client.post(
        "/community/forks",
        json={"original_skill_id": original.id, "forked_skill_id": copy.id},
        headers=auth(other),
    )

    assert response.status_code == 201
    assert response.json()["forked_skill_id"] == copy.id
    session.refresh(copy)
    assert copy.parent_skill_id == original.id


def test_link_fork_requires_owning_the_copy(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    category = make_category(session)
    original = make_skill(session, owner, category)
    someone_elses = make_skill(session, owner, category)

    response = client.post(
        "/community/forks",
        json={
            "original_skill_id": original.id,
            "forked_skill_id": someone_elses.id,
        },
        headers=auth(other),
    )

    assert response.status_code == 403
    assert count(session, Fork) == 0


def test_link_fork_twice_is_a_conflict(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    category = make_category(session)
    original = make_skill(session, owner, category)
    copy = make_skill(session, other, category)
    payload = {"original_skill_id": original.id, "forked_skill_id": copy.id}

    first = client.post("/community/forks", json=payload, headers=auth(other))
    second = client.post("/community/forks", json=payload, headers=auth(other))

    assert first.status_code == 201
    assert second.status_code == 409
    assert count(session, Fork) == 1


def test_link_fork_cannot_create_a_cycle(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session)
    category = make_category(session)
    original = make_skill(session, owner, category)
    child_id = fork(client, owner, original.id).json()["forked_skill_id"]

    response = client.post(
        "/community/forks",
        json={"original_skill_id": child_id, "forked_skill_id": original.id},
        headers=auth(owner),
    )

    assert response.status_code == 400
    assert session.get(Skill, original.id).parent_skill_id is None


# rating tests

def rate(client: TestClient, user: User | None, skill_id: int, value):
    headers = auth(user) if user else {}
    return client.put(
        f"/community/skills/{skill_id}/rating",
        json={"value": value},
        headers=headers,
    )


def test_rating_requires_login(client: TestClient, session: Session) -> None:
    owner = make_user(session)
    skill = make_skill(session, owner, make_category(session))

    response = rate(client, None, skill.id, 5)

    assert response.status_code == 401
    assert count(session, Rating) == 0


def test_rating_with_invalid_token_is_unauthorized(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session)
    skill = make_skill(session, owner, make_category(session))

    response = client.put(
        f"/community/skills/{skill.id}/rating",
        json={"value": 5},
        headers={"Authorization": "Bearer not-a-real-token"},
    )

    assert response.status_code == 401


@pytest.mark.parametrize("value", [0, -1, 6, 100, 4.5, 4.0, "4", True, None])
def test_invalid_rating_values_are_rejected(
    client: TestClient, session: Session, value
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = rate(client, user, skill.id, value)

    assert response.status_code == 422
    assert count(session, Rating) == 0


@pytest.mark.parametrize("value", [1, 2, 3, 4, 5])
def test_valid_rating_values_are_accepted(
    client: TestClient, session: Session, value: int
) -> None:
    user = make_user(session)
    skill = make_skill(session, make_user(session, "bob"), make_category(session))

    response = rate(client, user, skill.id, value)

    assert response.status_code == 200
    assert response.json()["value"] == value


def test_rating_missing_body_is_rejected(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.put(
        f"/community/skills/{skill.id}/rating", json={}, headers=auth(user)
    )

    assert response.status_code == 422


def test_rating_missing_skill_is_not_found(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)

    response = rate(client, user, 999, 5)

    assert response.status_code == 404
    assert count(session, Rating) == 0


def test_rating_another_users_private_skill_is_not_found(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session), is_public=False)

    response = rate(client, other, skill.id, 5)

    assert response.status_code == 404
    assert count(session, Rating) == 0


@pytest.mark.parametrize("is_public", [True, False])
def test_owner_cannot_rate_own_skill(
    client: TestClient, session: Session, is_public: bool
) -> None:
    owner = make_user(session)
    skill = make_skill(session, owner, make_category(session), is_public=is_public)

    response = rate(client, owner, skill.id, 5)

    assert response.status_code == 403
    assert response.json()["detail"] == "You can't rate your own skill."
    assert count(session, Rating) == 0


def test_rating_again_updates_the_existing_rating(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session))

    first = rate(client, other, skill.id, 2)
    second = rate(client, other, skill.id, 5)

    assert first.status_code == 200
    assert second.status_code == 200
    assert second.json()["id"] == first.json()["id"]
    assert second.json()["value"] == 5
    assert count(session, Rating) == 1


def test_average_rating_follows_updates(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    second_user = make_user(session, "fadi")
    third_user = make_user(session, "jay")
    first_user = make_user(session, "bob")
    skill = make_skill(session, owner, make_category(session))

    assert client.get(f"/skills/{skill.id}").json()["average_rating"] is None

    rate(client, first_user, skill.id, 5)
    rate(client, second_user, skill.id, 4)
    rate(client, third_user, skill.id, 1)
    assert client.get(f"/skills/{skill.id}").json()["average_rating"] == (
        pytest.approx(10 / 3)
    )

    rate(client, third_user, skill.id, 3)
    assert client.get(f"/skills/{skill.id}").json()["average_rating"] == 4.0


def test_ratings_are_separate_for_original_and_fork(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session))
    rate(client, other, original.id, 5)

    forked_id = fork(client, other, original.id).json()["forked_skill_id"]
    assert client.get(f"/skills/{forked_id}").json()["average_rating"] is None

    rate(client, owner, forked_id, 1)

    assert client.get(f"/skills/{original.id}").json()["average_rating"] == 5.0
    assert client.get(f"/skills/{forked_id}").json()["average_rating"] == 1.0

    rate(client, other, original.id, 3)

    assert client.get(f"/skills/{forked_id}").json()["average_rating"] == 1.0


def test_rating_upsert_recovers_from_a_lost_insert_race(
    session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner = make_user(session)
    skill = make_skill(session, owner, make_category(session))
    session.add(Rating(skill_id=skill.id, user_id=owner.id, value=2))
    session.commit()

    repo = CommunityRepository(session)
    real_get_rating = repo.get_rating
    calls = {"count": 0}

    # the first lookup misses, as if another request inserted the row
    # between this request's lookup and its insert
    def stale_get_rating(skill_id: int, user_id: int):
        calls["count"] += 1
        if calls["count"] == 1:
            return None
        return real_get_rating(skill_id, user_id)

    monkeypatch.setattr(repo, "get_rating", stale_get_rating)

    rating = repo.upsert_rating(skill.id, owner.id, 4)

    assert rating.value == 4
    assert count(session, Rating) == 1


def test_database_rejects_duplicate_rating(session: Session) -> None:
    owner = make_user(session)
    skill = make_skill(session, owner, make_category(session))
    session.add(Rating(skill_id=skill.id, user_id=owner.id, value=2))
    session.commit()

    session.add(Rating(skill_id=skill.id, user_id=owner.id, value=3))
    with pytest.raises(IntegrityError):
        session.commit()


# reading back the user's own rating


def get_my_rating(client: TestClient, user: User | None, skill_id: int):
    headers = auth(user) if user else {}
    return client.get(f"/community/skills/{skill_id}/rating", headers=headers)


def test_my_rating_is_null_before_rating(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session)
    skill = make_skill(session, owner, make_category(session))

    response = get_my_rating(client, owner, skill.id)

    assert response.status_code == 200
    assert response.json() is None


def test_my_rating_returns_the_latest_value(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session))
    rate(client, other, skill.id, 2)
    rated = rate(client, other, skill.id, 4)

    response = get_my_rating(client, other, skill.id)

    assert response.status_code == 200
    assert response.json() == rated.json()
    assert response.json()["value"] == 4


def test_my_rating_only_returns_the_current_users_rating(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session))
    rate(client, other, skill.id, 5)

    assert get_my_rating(client, owner, skill.id).json() is None
    assert get_my_rating(client, other, skill.id).json()["user_id"] == other.id


def test_my_rating_requires_login(client: TestClient, session: Session) -> None:
    owner = make_user(session)
    skill = make_skill(session, owner, make_category(session))

    assert get_my_rating(client, None, skill.id).status_code == 401


def test_my_rating_missing_skill_is_not_found(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)

    assert get_my_rating(client, user, 999).status_code == 404


def test_my_rating_on_another_users_private_skill_is_not_found(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session), is_public=False)

    assert get_my_rating(client, other, skill.id).status_code == 404


def test_my_rating_persists_across_sessions(tmp_path) -> None:
    """A rating saved in one request is read back by a later, separate one."""

    engine = create_engine(
        f"sqlite:///{tmp_path / 'persist.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    Sessions = sessionmaker(bind=engine)

    with Sessions() as setup:
        owner = make_user(setup, "andrei")
        rater = make_user(setup, "fadi")
        skill_id = make_skill(setup, owner, make_category(setup)).id
        headers = auth(rater)

    def fresh_session():
        db = Sessions()
        try:
            yield db
        finally:
            db.close()

    app = FastAPI()
    app.include_router(api_router)
    app.dependency_overrides[get_db] = fresh_session
    client = TestClient(app)

    client.put(
        f"/community/skills/{skill_id}/rating",
        json={"value": 3},
        headers=headers,
    )
    response = client.get(f"/community/skills/{skill_id}/rating", headers=headers)

    assert response.status_code == 200
    assert response.json()["value"] == 3
    engine.dispose()


def test_list_forks_for_skill(client: TestClient, session: Session) -> None:
    original_owner = make_user(session, "original_owner")
    fork_owner = make_user(session, "fork_owner")
    category = make_category(session)

    original = make_skill(session, original_owner, category)
    forked = make_skill(session, fork_owner, category)

    # Create the fork relationship.
    create_response = client.post(
        "/community/forks",
        json={
            "original_skill_id": original.id,
            "forked_skill_id": forked.id,
        },
        headers=auth(fork_owner),
    )
    assert create_response.status_code == 201

    # Visitors can retrieve public forks without logging in.
    response = client.get(
        f"/community/skills/{original.id}/forks",
    )

    assert response.status_code == 200
    assert len(response.json()) == 1

    fork_data = response.json()[0]

    assert fork_data["id"] == forked.id
    assert fork_data["title"] == forked.title
    assert fork_data["author"]["id"] == fork_owner.id
    assert fork_data["author"]["username"] == fork_owner.username
    assert fork_data["content"] == forked.content
    assert fork_data["description"] == forked.description
    assert fork_data["current_version"] == forked.current_version
    assert fork_data["is_public"] is True


def test_list_forks_returns_empty_list(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.get(
        f"/community/skills/{skill.id}/forks",
        headers=auth(user),
    )

    assert response.status_code == 200
    assert response.json() == []


def test_list_forks_for_missing_skill_returns_404(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)

    response = client.get(
        "/community/skills/999/forks",
        headers=auth(user),
    )

    assert response.status_code == 404


def test_list_forks_allows_unauthenticated_access(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.get(f"/community/skills/{skill.id}/forks")

    assert response.status_code == 200
    assert response.json() == []


def test_delete_routes_renew_an_old_login_cookie(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))
    client.post(f"/community/skills/{skill.id}/save", headers=auth(user))
    comment_id = client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "Helpful skill!"},
        headers=auth(user),
    ).json()["id"]

    expire = datetime.now(timezone.utc) + timedelta(minutes=5)
    old_cookie = jwt.encode(
        {"sub": str(user.id), "exp": expire},
        settings.secret_key,
        algorithm=settings.algorithm,
    )

    for path in (
        f"/community/skills/{skill.id}/save",
        f"/community/comments/{comment_id}",
    ):
        client.cookies.clear()
        client.cookies.set("access_token", old_cookie)

        response = client.delete(path)

        assert response.status_code == 204
        assert "access_token=" in response.headers["set-cookie"]
