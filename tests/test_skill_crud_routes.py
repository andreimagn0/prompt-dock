from collections.abc import Generator
from datetime import UTC, datetime

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.api.v1.routes import api_router
from app.core.auth import create_access_token
from app.core.database import Base, get_db
from app.models import Category, Skill, User


@pytest.fixture
def session(tmp_path) -> Generator[Session, None, None]:
    temp_engine = create_engine(
        f"sqlite:///{tmp_path / 'test.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(temp_engine)

    session = sessionmaker(bind=temp_engine)()
    yield session

    session.close()
    temp_engine.dispose()


@pytest.fixture
def client(session: Session) -> TestClient:
    app = FastAPI()
    app.include_router(api_router)
    app.dependency_overrides[get_db] = lambda: session
    return TestClient(app)


def make_user(session: Session, username: str = "andrei") -> User:
    user = User(
        username=username,
        email=f"{username}@example.com",
        password_hash="hashed",
    )
    session.add(user)
    session.commit()
    return user


def make_category(session: Session, name: str = "Writing") -> Category:
    category = Category(name=name)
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


def skill_body(category: Category, **overrides) -> dict:
    body = {
        "title": "Summarize",
        "description": "Summarizes text",
        "content": "Prompt text",
        "category_id": category.id,
    }
    return body | overrides


# create


def test_create_skill(client: TestClient, session: Session) -> None:
    user = make_user(session)
    category = make_category(session)

    response = client.post(
        "/skills", json=skill_body(category, user_id=999), headers=auth(user)
    )

    assert response.status_code == 201
    body = response.json()
    assert body["user_id"] == user.id
    assert body["current_version"] == 1
    assert body["is_public"] is True


def test_create_skill_requires_login(client: TestClient, session: Session) -> None:
    response = client.post("/skills", json=skill_body(make_category(session)))

    assert response.status_code == 401


def test_create_skill_unknown_category_is_400(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)

    response = client.post(
        "/skills",
        json={
            "title": "Summarize",
            "description": "Summarizes text",
            "content": "Prompt text",
            "category_id": 999,
        },
        headers=auth(user),
    )

    assert response.status_code == 400


def test_quality_recommendations_do_not_block_saving(
    client: TestClient, session: Session
) -> None:
    # The quality checklist is advice shown in the form; the API only enforces
    # the required fields, so a bare public skill still saves and updates
    user = make_user(session)
    category = make_category(session)
    bare = {"title": "x", "description": "x", "content": "x"}

    created = client.post(
        "/skills", json=skill_body(category, **bare), headers=auth(user)
    )
    assert created.status_code == 201
    assert created.json()["is_public"] is True

    updated = client.put(
        f"/skills/{created.json()['id']}",
        json={"content": "{topic} " * 3},
        headers=auth(user),
    )
    assert updated.status_code == 200
    assert updated.json()["content"] == "{topic} " * 3


def test_create_skill_with_tags(client: TestClient, session: Session) -> None:
    user = make_user(session)
    category = make_category(session)

    response = client.post(
        "/skills",
        json=skill_body(category, tags=["Writing", "Code Review", "writing"]),
        headers=auth(user),
    )

    assert response.status_code == 201
    assert response.json()["tags"] == ["code-review", "writing"]
    skill_id = response.json()["id"]
    assert client.get(f"/skills/{skill_id}").json()["tags"] == [
        "code-review",
        "writing",
    ]


def test_create_skill_without_tags_has_none(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)

    response = client.post(
        "/skills", json=skill_body(make_category(session)), headers=auth(user)
    )

    assert response.json()["tags"] == []


@pytest.mark.parametrize(
    ("tags", "message"),
    [
        (["ok", "not ok!"], "Tags can only use letters, numbers"),
        (["x" * 31], "Tags must be 30 characters or fewer."),
        ([""], "Tags cannot be empty."),
        ([f"tag{n}" for n in range(11)], "at most 10 items"),
    ],
)
def test_create_skill_rejects_invalid_tags(
    client: TestClient, session: Session, tags: list[str], message: str
) -> None:
    user = make_user(session)

    response = client.post(
        "/skills",
        json=skill_body(make_category(session), tags=tags),
        headers=auth(user),
    )

    assert response.status_code == 422
    assert message in response.json()["detail"][0]["msg"]


# update


def test_owner_replaces_and_clears_tags(client: TestClient, session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    skill_id = client.post(
        "/skills", json=skill_body(category, tags=["a", "b"]), headers=auth(user)
    ).json()["id"]

    renamed = client.put(
        f"/skills/{skill_id}", json={"title": "Renamed"}, headers=auth(user)
    )
    replaced = client.put(
        f"/skills/{skill_id}", json={"tags": ["c", "B"]}, headers=auth(user)
    )
    cleared = client.put(f"/skills/{skill_id}", json={"tags": []}, headers=auth(user))

    assert renamed.json()["tags"] == ["a", "b"]
    assert replaced.json()["tags"] == ["b", "c"]
    assert cleared.status_code == 200
    assert cleared.json()["tags"] == []
    assert cleared.json()["current_version"] == 4


def test_update_rejects_invalid_tags(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.put(
        f"/skills/{skill.id}", json={"tags": ["bad tag!"]}, headers=auth(user)
    )

    assert response.status_code == 422
    assert client.get(f"/skills/{skill.id}").json()["current_version"] == 1


def test_owner_updates_skill(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.put(
        f"/skills/{skill.id}", json={"title": "New title"}, headers=auth(user)
    )

    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "New title"
    assert body["description"] == "Summarizes text"
    assert body["current_version"] == 2


def test_update_by_non_owner_is_403(client: TestClient, session: Session) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session))

    response = client.put(
        f"/skills/{skill.id}", json={"title": "Hijacked"}, headers=auth(other)
    )

    assert response.status_code == 403


def test_update_private_skill_by_non_owner_is_404(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session), is_public=False)

    response = client.put(
        f"/skills/{skill.id}", json={"title": "Hijacked"}, headers=auth(other)
    )

    assert response.status_code == 404


def test_update_unknown_skill_is_404(client: TestClient, session: Session) -> None:
    user = make_user(session)

    response = client.put("/skills/999", json={"title": "X"}, headers=auth(user))

    assert response.status_code == 404


def test_update_unknown_category_is_400(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))

    response = client.put(
        f"/skills/{skill.id}", json={"category_id": 999}, headers=auth(user)
    )

    assert response.status_code == 400


def test_update_requires_login(client: TestClient, session: Session) -> None:
    skill = make_skill(session, make_user(session), make_category(session))

    response = client.put(f"/skills/{skill.id}", json={"title": "X"})

    assert response.status_code == 401


# delete


def test_owner_deletes_skill(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user, make_category(session))
    skill_id = skill.id

    response = client.delete(f"/skills/{skill_id}", headers=auth(user))

    assert response.status_code == 200
    assert response.json() == {"message": "Skill deleted"}
    assert session.get(Skill, skill_id) is None


def test_delete_by_non_owner_is_403(client: TestClient, session: Session) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session))

    response = client.delete(f"/skills/{skill.id}", headers=auth(other))

    assert response.status_code == 403


def test_delete_unknown_skill_is_404(client: TestClient, session: Session) -> None:
    user = make_user(session)

    response = client.delete("/skills/999", headers=auth(user))

    assert response.status_code == 404


def test_delete_requires_login(client: TestClient, session: Session) -> None:
    skill = make_skill(session, make_user(session), make_category(session))

    response = client.delete(f"/skills/{skill.id}")

    assert response.status_code == 401

def test_user_skills_lists_only_their_public_skills(client: TestClient, session: Session) -> None:
    owner = make_user(session)
    other = make_user(session, "bob")
    category = make_category(session)
    make_skill(session, owner, category)
    make_skill(session, owner, category, is_public=False)
    make_skill(session, other, category)

    response = client.get(f"/users/{owner.id}/skills")

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert [skill["user_id"] for skill in body["data"]] == [owner.id]


def test_user_skills_empty_for_user_without_skills(client: TestClient, session: Session) -> None:
    user = make_user(session)

    response = client.get(f"/users/{user.id}/skills")

    assert response.status_code == 200
    assert response.json()["data"] == []


def test_user_skills_unknown_user_is_404(client: TestClient) -> None:
    response = client.get("/users/999/skills")

    assert response.status_code == 404


# GET /users/me/skills


def test_my_skills_includes_private_skills(client: TestClient, session: Session) -> None:
    owner = make_user(session)
    category = make_category(session)
    public = make_skill(session, owner, category)
    private = make_skill(session, owner, category, is_public=False)

    response = client.get("/users/me/skills", headers=auth(owner))

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2
    assert {skill["id"] for skill in body["data"]} == {public.id, private.id}


def test_my_skills_excludes_other_users_skills(client: TestClient, session: Session) -> None:
    owner = make_user(session)
    other = make_user(session, "bob")
    category = make_category(session)
    make_skill(session, other, category)
    make_skill(session, other, category, is_public=False)

    response = client.get("/users/me/skills", headers=auth(owner))

    assert response.status_code == 200
    assert response.json() == {"data": [], "page": 1, "limit": 10, "total": 0}


def test_my_skills_newest_first_and_paged(client: TestClient, session: Session) -> None:
    owner = make_user(session)
    category = make_category(session)
    skills = [make_skill(session, owner, category) for _ in range(3)]
    for offset, skill in enumerate(skills):
        skill.created_at = datetime(2026, 1, 1 + offset, tzinfo=UTC)
    session.commit()

    first = client.get("/users/me/skills", params={"limit": 2}, headers=auth(owner))
    second = client.get(
        "/users/me/skills", params={"limit": 2, "page": 2}, headers=auth(owner)
    )

    assert [s["id"] for s in first.json()["data"]] == [skills[2].id, skills[1].id]
    assert [s["id"] for s in second.json()["data"]] == [skills[0].id]
    assert first.json()["total"] == 3


def test_my_skills_requires_login(client: TestClient) -> None:
    response = client.get("/users/me/skills")

    assert response.status_code == 401


@pytest.mark.parametrize("params", [{"page": 0}, {"limit": 0}, {"limit": 101}])
def test_my_skills_rejects_bad_params(
    client: TestClient, session: Session, params: dict
) -> None:
    owner = make_user(session)

    response = client.get("/users/me/skills", params=params, headers=auth(owner))

    assert response.status_code == 422

def test_read_public_skill(client: TestClient, session: Session) -> None:
    skill = make_skill(session, make_user(session), make_category(session))

    response = client.get(f"/skills/{skill.id}")

    assert response.status_code == 200
    assert response.json()["title"] == "Summarize"


def test_read_private_skill_as_owner(client: TestClient, session: Session) -> None:
    owner = make_user(session)
    skill = make_skill(session, owner, make_category(session), is_public=False)

    response = client.get(f"/skills/{skill.id}", headers=auth(owner))

    assert response.status_code == 200


def test_read_private_skill_hidden_from_others(client: TestClient, session: Session) -> None:
    owner = make_user(session)
    other = make_user(session, "bob")
    skill = make_skill(session, owner, make_category(session), is_public=False)

    assert client.get(f"/skills/{skill.id}").status_code == 404
    assert client.get(f"/skills/{skill.id}", headers=auth(other)).status_code == 404


def test_read_unknown_skill_is_404(client: TestClient) -> None:
    response = client.get("/skills/999")

    assert response.status_code == 404