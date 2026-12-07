from collections.abc import Generator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.api.v1.routes import api_router
from app.core.auth import create_access_token
from app.core.database import Base, get_db
from app.models import Category, Collection, CollectionItem, Skill, User


@pytest.fixture
def session(tmp_path) -> Generator[Session, None, None]:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'collections_test.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    test_session = sessionmaker(bind=engine)()
    yield test_session
    test_session.close()
    engine.dispose()


@pytest.fixture
def client(session: Session) -> Generator[TestClient, None, None]:
    app = FastAPI()
    app.include_router(api_router)
    app.dependency_overrides[get_db] = lambda: session
    yield TestClient(app)
    app.dependency_overrides.clear()


def make_user(session: Session, username: str = "jay") -> User:
    user = User(username=username, email=f"{username}@example.com", password_hash="hashed")
    session.add(user)
    session.commit()
    return user


def make_skill(session: Session, user: User, is_public: bool = True, title: str = "Summarize") -> Skill:
    category = session.scalar(select(Category)) or Category(name="Writing")
    skill = Skill(
        title=title,
        description="Summarizes text",
        content="Prompt text",
        user_id=user.id,
        category=category,
        is_public=is_public,
    )
    session.add(skill)
    session.commit()
    return skill


def make_collection(session: Session, user: User, name: str = "School", skills: tuple[Skill, ...] = ()) -> Collection:
    collection = Collection(user_id=user.id, name=name)
    collection.items = [CollectionItem(skill_id=skill.id) for skill in skills]
    session.add(collection)
    session.commit()
    return collection


def auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def count(session: Session, model) -> int:
    return session.scalar(select(func.count()).select_from(model))


# models


def test_deleting_collection_keeps_its_skills(session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user)
    collection = make_collection(session, user, skills=(skill,))

    session.delete(collection)
    session.commit()

    assert count(session, CollectionItem) == 0
    assert session.get(Skill, skill.id) is not None


def test_deleting_skill_removes_it_from_collections(session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user)
    collection = make_collection(session, user, skills=(skill,))

    session.execute(delete(Skill).where(Skill.id == skill.id))
    session.commit()
    session.expire_all()

    assert count(session, CollectionItem) == 0
    assert session.get(Collection, collection.id) is not None


def test_skill_is_in_a_collection_once(session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user)
    collection = make_collection(session, user, skills=(skill,))

    session.add(CollectionItem(collection_id=collection.id, skill_id=skill.id))
    with pytest.raises(IntegrityError):
        session.commit()


# API


def create(client: TestClient, user: User, name: str):
    return client.post("/collections", json={"name": name}, headers=auth(user))


def test_create_and_list_collections(client: TestClient, session: Session) -> None:
    user = make_user(session)

    created = create(client, user, "  School  ")
    create(client, user, "Coding")
    listed = client.get("/collections", headers=auth(user))

    assert created.status_code == 201
    assert created.json()["name"] == "School"
    assert created.json()["skill_ids"] == []
    assert [c["name"] for c in listed.json()] == ["Coding", "School"]


def test_collections_list_only_your_own(client: TestClient, session: Session) -> None:
    jay = make_user(session)
    make_collection(session, make_user(session, "bob"), "Bob's")

    assert client.get("/collections", headers=auth(jay)).json() == []


@pytest.mark.parametrize("name", ["", "   ", "x" * 51])
def test_collection_name_must_be_1_to_50_characters(
    client: TestClient, session: Session, name: str
) -> None:
    response = create(client, make_user(session), name)

    assert response.status_code == 422
    assert count(session, Collection) == 0


def test_duplicate_collection_name_is_a_conflict_whatever_the_case(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    create(client, user, "School")

    response = create(client, user, "school")

    assert response.status_code == 409
    assert response.json()["detail"] == "You already have a collection with that name."


def test_two_users_can_use_the_same_name(client: TestClient, session: Session) -> None:
    create(client, make_user(session), "School")

    assert create(client, make_user(session, "bob"), "School").status_code == 201


def test_rename_collection(client: TestClient, session: Session) -> None:
    user = make_user(session)
    collection = make_collection(session, user)

    response = client.patch(
        f"/collections/{collection.id}", json={"name": "Uni"}, headers=auth(user)
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Uni"


def test_rename_to_its_own_name_is_allowed(client: TestClient, session: Session) -> None:
    user = make_user(session)
    collection = make_collection(session, user)

    response = client.patch(
        f"/collections/{collection.id}", json={"name": "SCHOOL"}, headers=auth(user)
    )

    assert response.status_code == 200
    assert response.json()["name"] == "SCHOOL"


def test_rename_to_another_collections_name_is_a_conflict(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    make_collection(session, user, "School")
    work = make_collection(session, user, "Work")

    response = client.patch(
        f"/collections/{work.id}", json={"name": "School"}, headers=auth(user)
    )

    assert response.status_code == 409


def test_delete_collection_keeps_skills(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user)
    collection = make_collection(session, user, skills=(skill,))

    response = client.delete(f"/collections/{collection.id}", headers=auth(user))

    assert response.status_code == 204
    assert count(session, Collection) == 0
    assert count(session, CollectionItem) == 0
    assert count(session, Skill) == 1


def test_add_skill_and_see_it_in_the_collection(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, make_user(session, "bob"))
    collection = make_collection(session, user)

    added = client.post(
        f"/collections/{collection.id}/skills/{skill.id}", headers=auth(user)
    )
    detail = client.get(f"/collections/{collection.id}", headers=auth(user))

    assert added.status_code == 201
    assert added.json()["skill_ids"] == [skill.id]
    assert detail.json()["name"] == "School"
    assert [s["id"] for s in detail.json()["skills"]] == [skill.id]
    assert detail.json()["skills"][0]["author"]["username"] == "bob"


def test_skill_can_be_in_more_than_one_collection(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user)
    school = make_collection(session, user, "School")
    work = make_collection(session, user, "Work")

    for collection in (school, work):
        response = client.post(
            f"/collections/{collection.id}/skills/{skill.id}", headers=auth(user)
        )
        assert response.status_code == 201


def test_adding_a_skill_twice_is_a_conflict(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user)
    collection = make_collection(session, user, skills=(skill,))

    response = client.post(
        f"/collections/{collection.id}/skills/{skill.id}", headers=auth(user)
    )

    assert response.status_code == 409
    assert response.json()["detail"] == "Skill is already in this collection."


def test_cannot_add_another_users_private_skill(client: TestClient, session: Session) -> None:
    user = make_user(session)
    private = make_skill(session, make_user(session, "bob"), is_public=False)
    collection = make_collection(session, user)

    response = client.post(
        f"/collections/{collection.id}/skills/{private.id}", headers=auth(user)
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Skill not found."
    assert count(session, CollectionItem) == 0


def test_owner_can_add_own_private_skill(client: TestClient, session: Session) -> None:
    user = make_user(session)
    private = make_skill(session, user, is_public=False)
    collection = make_collection(session, user)

    response = client.post(
        f"/collections/{collection.id}/skills/{private.id}", headers=auth(user)
    )

    assert response.status_code == 201


def test_cannot_add_missing_skill(client: TestClient, session: Session) -> None:
    user = make_user(session)
    collection = make_collection(session, user)

    response = client.post(f"/collections/{collection.id}/skills/999", headers=auth(user))

    assert response.status_code == 404


def test_remove_skill_from_collection(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, user)
    collection = make_collection(session, user, skills=(skill,))

    response = client.delete(
        f"/collections/{collection.id}/skills/{skill.id}", headers=auth(user)
    )

    assert response.status_code == 204
    assert count(session, CollectionItem) == 0
    assert count(session, Skill) == 1


def test_removing_a_skill_not_in_the_collection_is_not_found(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    skill = make_skill(session, user)
    collection = make_collection(session, user)

    response = client.delete(
        f"/collections/{collection.id}/skills/{skill.id}", headers=auth(user)
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Skill is not in this collection."


def test_skill_that_becomes_private_is_hidden(client: TestClient, session: Session) -> None:
    user = make_user(session)
    skill = make_skill(session, make_user(session, "bob"))
    collection = make_collection(session, user, skills=(skill,))

    skill.is_public = False
    session.commit()

    detail = client.get(f"/collections/{collection.id}", headers=auth(user))
    listed = client.get("/collections", headers=auth(user))

    assert detail.json()["skills"] == []
    assert listed.json()[0]["skill_ids"] == []


@pytest.mark.parametrize(
    "method, path",
    [
        ("get", "/collections/{id}"),
        ("patch", "/collections/{id}"),
        ("delete", "/collections/{id}"),
        ("post", "/collections/{id}/skills/{skill}"),
        ("delete", "/collections/{id}/skills/{skill}"),
    ],
)
def test_another_users_collection_is_not_found(
    client: TestClient, session: Session, method: str, path: str
) -> None:
    owner = make_user(session)
    skill = make_skill(session, owner)
    collection = make_collection(session, owner, skills=(skill,))
    other = make_user(session, "bob")

    response = client.request(
        method,
        path.format(id=collection.id, skill=skill.id),
        json={"name": "Mine now"} if method == "patch" else None,
        headers=auth(other),
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Collection not found."
    session.expire_all()
    assert session.get(Collection, collection.id).name == "School"
    assert count(session, CollectionItem) == 1


@pytest.mark.parametrize(
    "method, path",
    [
        ("get", "/collections"),
        ("post", "/collections"),
        ("get", "/collections/1"),
        ("patch", "/collections/1"),
        ("delete", "/collections/1"),
        ("post", "/collections/1/skills/1"),
        ("delete", "/collections/1/skills/1"),
    ],
)
def test_collections_require_login(client: TestClient, method: str, path: str) -> None:
    response = client.request(method, path, json={"name": "School"})

    assert response.status_code == 401
