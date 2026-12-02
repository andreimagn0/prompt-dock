
from collections.abc import Generator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.api.v1.routes import api_router
from app.core.auth import create_access_token
from app.core.database import Base, get_db
from app.models import Category, Skill, User
from app.models.comment import Comment
from app.models.fork import Fork
from app.models.rating import Rating
from app.models.saved_skill import SavedSkill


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
    skill = make_skill(session, user, make_category(session))

    response = client.put(
        f"/community/skills/{skill.id}/rating",
        json={"value": 5},
        headers=auth(user),
    )

    assert response.status_code == 200
    assert response.json()["value"] == 5


def test_get_my_rating(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    client.put(
        f"/community/skills/{skill.id}/rating",
        json={"value": 4},
        headers=auth(user),
    )

    response = client.get(
        f"/community/skills/{skill.id}/rating/me",
        headers=auth(user),
    )

    assert response.status_code == 200
    assert response.json()["value"] == 4
    assert response.json()["user_id"] == user.id
    assert response.json()["skill_id"] == skill.id


def test_get_my_rating_when_not_rated(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.get(
        f"/community/skills/{skill.id}/rating/me",
        headers=auth(user),
    )

    assert response.status_code == 200
    assert response.json() is None


def test_get_my_rating_requires_login(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.get(
        f"/community/skills/{skill.id}/rating/me"
    )

    assert response.status_code == 401


def test_get_my_rating_for_missing_skill_returns_404(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)

    response = client.get(
        "/community/skills/999/rating/me",
        headers=auth(user),
    )

    assert response.status_code == 404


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
    skill = make_skill(
        session, owner, make_category(session), is_public=False
    )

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
        headers=auth(owner),
    )
    client.put(
        f"/community/skills/{skill.id}/rating",
        json={"value": 5},
        headers=auth(other),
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


def test_delete_account_with_comments_ratings_and_saves(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session))

    other_id = other.id

    comment_response = client.post(
        f"/community/skills/{skill.id}/comments",
        json={"content": "Nice"},
        headers=auth(other),
    )
    assert comment_response.status_code == 201

    rating_response = client.put(
        f"/community/skills/{skill.id}/rating",
        json={"value": 5},
        headers=auth(other),
    )
    assert rating_response.status_code == 200

    save_response = client.post(
        f"/community/skills/{skill.id}/save",
        headers=auth(other),
    )
    assert save_response.status_code == 201

    response = client.delete("/users/me", headers=auth(other))

    assert response.status_code == 200

    # Verify the deleted user's community activity is removed from the database.
    assert session.query(Comment).filter_by(user_id=other_id).count() == 0
    assert session.query(Rating).filter_by(user_id=other_id).count() == 0
    assert session.query(SavedSkill).filter_by(user_id=other_id).count() == 0

    # The deleted user's comments should no longer appear publicly.
    comments_response = client.get(
        f"/community/skills/{skill.id}/comments"
    )
    assert comments_response.status_code == 200
    assert comments_response.json() == []


def test_delete_account_whose_skill_was_forked(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    category = make_category(session)
    original = make_skill(session, owner, category)
    forked = make_skill(session, other, category)

    original_id = original.id
    forked_id = forked.id

    fork_response = client.post(
        "/community/forks",
        json={
            "original_skill_id": original_id,
            "forked_skill_id": forked_id,
        },
        headers=auth(other),
    )
    assert fork_response.status_code == 201

    # Delete the owner of the original skill.
    delete_original_owner = client.delete(
        "/users/me",
        headers=auth(owner),
    )
    assert delete_original_owner.status_code == 200

    # The original skill and fork association should be deleted.
    assert session.query(Skill).filter_by(id=original_id).count() == 0
    assert session.query(Fork).filter_by(original_skill_id=original_id).count() == 0

    # The forked skill belongs to the other user, so it should survive.
    assert session.query(Skill).filter_by(id=forked_id).count() == 1

    # Delete the owner of the fork.
    delete_fork_owner = client.delete(
        "/users/me",
        headers=auth(other),
    )
    assert delete_fork_owner.status_code == 200

    # The fork owner's skill should now be deleted as well.
    assert session.query(Skill).filter_by(id=forked_id).count() == 0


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

    # Retrieve the forks of the original skill.
    response = client.get(
        f"/community/skills/{original.id}/forks",
        headers=auth(original_owner),
    )
    assert linked.status_code == 201

    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["original_skill_id"] == original.id
    assert response.json()[0]["forked_skill_id"] == forked.id
    assert response.json()[0]["user_id"] == fork_owner.id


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


def test_list_forks_requires_login(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.get(f"/community/skills/{skill.id}/forks")

    assert response.status_code == 401
