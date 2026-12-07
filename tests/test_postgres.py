"""Foreign-key and deletion behavior checked against a real PostgreSQL server.

SQLite and PostgreSQL enforce constraints differently, so these tests run the
same deletion and fork scenarios on PostgreSQL. They are skipped unless
TEST_DATABASE_URL points at a PostgreSQL database, for example:

    TEST_DATABASE_URL=postgresql+psycopg://user:pass@localhost:5432/promptdock_test

Each test creates its own schema and drops it afterwards, so existing tables
are never touched. Use a separate test database anyway.
"""

import os
from collections.abc import Generator
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session, sessionmaker

from app.api.v1.routes import api_router
from app.core.database import Base, get_db
from app.models import (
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
from app.repository.tag import get_or_create_tags
from app.seed import seed
from tests.test_community import auth, count, make_category, make_skill, make_user
from tests.test_seed import counts

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "")


@pytest.fixture
def engine() -> Generator[Engine, None, None]:
    if not TEST_DATABASE_URL.startswith("postgresql"):
        pytest.skip("Set TEST_DATABASE_URL to a PostgreSQL database to run these.")

    schema = f"test_{uuid4().hex[:12]}"
    admin = create_engine(TEST_DATABASE_URL)
    try:
        with admin.begin() as conn:
            conn.execute(text(f'CREATE SCHEMA "{schema}"'))
    except OperationalError:
        admin.dispose()
        pytest.skip("PostgreSQL at TEST_DATABASE_URL is not reachable.")

    pg_engine = create_engine(
        TEST_DATABASE_URL,
        connect_args={"options": f"-csearch_path={schema}"},
    )
    Base.metadata.create_all(pg_engine)
    yield pg_engine

    pg_engine.dispose()
    with admin.begin() as conn:
        conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
    admin.dispose()


@pytest.fixture
def sessions(engine: Engine) -> sessionmaker:
    # same settings as app.core.database.SessionLocal
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


@pytest.fixture
def session(sessions: sessionmaker) -> Generator[Session, None, None]:
    with sessions() as db:
        yield db


@pytest.fixture
def client(sessions: sessionmaker) -> Generator[TestClient, None, None]:
    """Each request gets its own session, like the real app."""

    def request_session():
        db = sessions()
        try:
            yield db
        finally:
            db.close()

    app = FastAPI()
    app.include_router(api_router)
    app.dependency_overrides[get_db] = request_session
    yield TestClient(app)


def add_community_records(session: Session, skill: Skill, user: User) -> None:
    """Give a skill a comment, rating, save, and version from user."""

    session.add_all(
        [
            Comment(skill_id=skill.id, user_id=user.id, content="Nice"),
            Rating(skill_id=skill.id, user_id=user.id, value=4),
            SavedSkill(skill_id=skill.id, user_id=user.id),
            SkillVersion(
                skill_id=skill.id,
                version_number=1,
                title=skill.title,
                created_by=skill.user_id,
            ),
        ]
    )
    session.commit()


def fork_of(session: Session, original: Skill, user: User) -> Skill:
    copy = Skill(
        title="Summarize (Fork)",
        description=original.description,
        content=original.content,
        category_id=original.category_id,
        user_id=user.id,
        parent_skill_id=original.id,
    )
    session.add(copy)
    session.flush()
    session.add(
        Fork(original_skill_id=original.id, forked_skill_id=copy.id, user_id=user.id)
    )
    session.commit()
    return copy


# database-level foreign keys (plain SQL deletes, no ORM cascades)


def test_deleting_original_in_sql_cascades_and_keeps_fork(session: Session) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session))
    add_community_records(session, original, other)
    copy = fork_of(session, original, other)
    copy_id = copy.id

    session.execute(delete(Skill).where(Skill.id == original.id))
    session.commit()
    session.expire_all()

    for model in (Comment, Rating, SavedSkill, SkillVersion, Fork):
        assert count(session, model) == 0, model.__name__
    assert session.get(Skill, copy_id).parent_skill_id is None


def test_deleting_fork_copy_in_sql_removes_only_its_fork_record(
    session: Session,
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session))
    add_community_records(session, original, other)
    copy = fork_of(session, original, other)

    session.execute(delete(Skill).where(Skill.id == copy.id))
    session.commit()

    assert count(session, Fork) == 0
    assert count(session, Skill) == 1
    assert count(session, Comment) == 1
    assert count(session, Rating) == 1


def test_fork_check_and_unique_constraints(session: Session) -> None:
    owner = make_user(session)
    category = make_category(session)
    first = make_skill(session, owner, category)
    second = make_skill(session, owner, category)
    copy = fork_of(session, first, owner)

    session.add(
        Fork(original_skill_id=first.id, forked_skill_id=first.id, user_id=owner.id)
    )
    with pytest.raises(IntegrityError, match="ck_fork_not_self"):
        session.commit()
    session.rollback()

    session.add(
        Fork(original_skill_id=second.id, forked_skill_id=copy.id, user_id=owner.id)
    )
    with pytest.raises(IntegrityError):
        session.commit()


def test_rating_constraints(session: Session) -> None:
    owner = make_user(session)
    skill = make_skill(session, owner, make_category(session))

    session.add(Rating(skill_id=skill.id, user_id=owner.id, value=6))
    with pytest.raises(IntegrityError, match="ck_rating_value"):
        session.commit()
    session.rollback()

    session.add(Rating(skill_id=skill.id, user_id=owner.id, value=3))
    session.commit()
    session.add(Rating(skill_id=skill.id, user_id=owner.id, value=4))
    with pytest.raises(IntegrityError, match="uq_rating_user_skill"):
        session.commit()


# API deletion behavior


def test_delete_skill_with_forks_comments_ratings_and_saves(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session))
    add_community_records(session, original, other)
    forked = client.post(
        "/community/forks",
        json={"original_skill_id": original.id},
        headers=auth(other),
    )
    assert forked.status_code == 201
    copy_id = forked.json()["forked_skill_id"]

    response = client.delete(f"/skills/{original.id}", headers=auth(owner))

    assert response.status_code == 200
    assert client.get(f"/skills/{original.id}").status_code == 404
    assert client.get(f"/skills/{copy_id}").json()["parent_skill_id"] is None
    for model in (Comment, Rating, SavedSkill, SkillVersion, Fork):
        assert count(session, model) == 0, model.__name__


def test_delete_accounts_after_forking_commenting_and_rating(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    original = make_skill(session, owner, make_category(session))
    add_community_records(session, original, other)
    forked = client.post(
        "/community/forks",
        json={"original_skill_id": original.id},
        headers=auth(other),
    )
    copy_id = forked.json()["forked_skill_id"]
    # the owner engages with the fork too, and forks their own skill
    add_community_records(session, session.get(Skill, copy_id), owner)
    assert (
        client.post(
            "/community/forks",
            json={"original_skill_id": original.id},
            headers=auth(owner),
        ).status_code
        == 201
    )

    assert client.delete("/users/me", headers=auth(owner)).status_code == 200
    session.expire_all()
    assert client.get(f"/skills/{copy_id}").json()["parent_skill_id"] is None

    assert client.delete("/users/me", headers=auth(other)).status_code == 200
    session.expire_all()
    for model in (Skill, Comment, Rating, SavedSkill, SkillVersion, Fork, User):
        assert count(session, model) == 0, model.__name__


# fork atomicity and rating persistence


def test_failed_fork_rolls_back_on_postgres(
    client: TestClient, session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner = make_user(session)
    original = make_skill(session, owner, make_category(session))

    # the fork record points at a missing user, so the commit fails after
    # the copied skill has been flushed
    def broken_fork(**fields):
        return Fork(**{**fields, "user_id": 999_999})

    monkeypatch.setattr(community_repository, "Fork", broken_fork)

    response = client.post(
        "/community/forks",
        json={"original_skill_id": original.id},
        headers=auth(owner),
    )

    assert response.status_code == 409
    assert count(session, Skill) == 1
    assert count(session, Fork) == 0


def test_rating_persists_and_is_returned_on_later_requests(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    other = make_user(session, "fadi")
    skill = make_skill(session, owner, make_category(session))
    url = f"/community/skills/{skill.id}/rating"

    assert client.get(url, headers=auth(other)).json() is None

    client.put(url, json={"value": 2}, headers=auth(other))
    client.put(url, json={"value": 5}, headers=auth(other))

    mine = client.get(url, headers=auth(other))
    assert mine.status_code == 200
    assert mine.json()["value"] == 5
    assert client.get(f"/skills/{skill.id}").json()["average_rating"] == 5.0
    assert count(session, Rating) == 1


# tags and discovery


def test_adding_an_existing_tag_from_another_session_reuses_it(
    sessions: sessionmaker,
) -> None:
    with sessions() as first, sessions() as second:
        [made] = get_or_create_tags(first, ["email"])
        first.commit()

        # the second session would hit the unique constraint without ON CONFLICT
        [found] = get_or_create_tags(second, ["email", "ai"])[:1]
        second.commit()

        assert found.id == made.id
        assert count(second, Tag) == 2


def test_tag_filter_search_and_rating_sort_on_postgres(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "andrei")
    rater = make_user(session, "fadi")
    category = make_category(session)
    rated = make_skill(session, owner, category)
    unrated = make_skill(session, owner, category)
    session.add(Rating(skill_id=rated.id, user_id=rater.id, value=4))
    session.commit()
    for skill_id in (rated.id, unrated.id):
        client.put(
            f"/skills/{skill_id}", json={"tags": ["Email", "AI"]}, headers=auth(owner)
        )

    by_rating = client.get("/skills", params={"sort": "rating"}).json()["data"]
    by_tags = client.get("/skills", params=[("tag", "email"), ("tag", "ai")])
    by_search = client.get("/skills", params={"search": "EMA"})

    # PostgreSQL puts NULLs first in DESC order unless told otherwise
    assert [s["id"] for s in by_rating] == [rated.id, unrated.id]
    assert by_tags.json()["total"] == 2
    assert by_search.json()["total"] == 2
    assert count(session, Tag) == 2


# presentation seed


def test_seed_runs_twice_without_duplicates(session: Session) -> None:
    first = seed(session)
    after_first = counts(session)

    second = seed(session)

    assert sum(first.values()) > 0
    assert sum(second.values()) == 0
    assert counts(session) == after_first
