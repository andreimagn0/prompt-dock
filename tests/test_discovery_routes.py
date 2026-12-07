from collections.abc import Generator
from datetime import datetime, timezone

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.api.v1.routes import api_router
from app.core.database import Base, get_db
from app.models import Category, Rating, Skill, Tag, User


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
    session: Session,
    user: User,
    category: Category,
    title: str = "Summarize",
    description: str = "Summarizes text",
    is_public: bool = True,
    tags: tuple[str, ...] = (),
) -> Skill:
    skill = Skill(
        title=title,
        description=description,
        content="Prompt text",
        user_id=user.id,
        category_id=category.id,
        is_public=is_public,
        tags=[get_tag(session, name) for name in tags],
    )
    session.add(skill)
    session.commit()
    return skill


def get_tag(session: Session, name: str) -> Tag:
    tag = session.query(Tag).filter_by(name=name).first()
    if tag is None:
        tag = Tag(name=name)
        session.add(tag)
    return tag


def titles(response) -> list[str]:
    return [skill["title"] for skill in response.json()["data"]]


def test_browse_categories_sorted_by_name(client: TestClient, session: Session) -> None:
    make_category(session, "Writing")
    make_category(session, "Coding")

    response = client.get("/categories")

    assert response.status_code == 200
    assert [c["name"] for c in response.json()] == ["Coding", "Writing"]


def test_category_detail_shows_public_skills_only(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    category = make_category(session)
    make_skill(session, user, category, title="Public")
    make_skill(session, user, category, title="Private", is_public=False)

    response = client.get(f"/categories/{category.id}")

    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "Writing"
    assert [s["title"] for s in body["skills"]] == ["Public"]


def test_category_detail_unknown_is_404(client: TestClient) -> None:
    response = client.get("/categories/999")

    assert response.status_code == 404


def test_browse_skills_hides_private(client: TestClient, session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    make_skill(session, user, category, title="Public")
    make_skill(session, user, category, title="Private", is_public=False)

    response = client.get("/skills")

    assert response.status_code == 200
    assert titles(response) == ["Public"]
    assert response.json()["total"] == 1


def test_browse_skills_search_and_filter(client: TestClient, session: Session) -> None:
    user = make_user(session)
    writing = make_category(session, "Writing")
    coding = make_category(session, "Coding")
    make_skill(session, user, writing, title="Email writer")
    make_skill(session, user, coding, title="Email parser")
    make_skill(session, user, coding, title="Bug finder")

    searched = client.get("/skills", params={"search": "EMAIL", "sort": "title"})
    filtered = client.get(
        "/skills", params={"category_id": coding.id, "sort": "title"}
    )

    assert titles(searched) == ["Email parser", "Email writer"]
    assert titles(filtered) == ["Bug finder", "Email parser"]


def test_browse_skills_pages(client: TestClient, session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    for title in ["A", "B", "C", "D", "E"]:
        make_skill(session, user, category, title=title)

    response = client.get("/skills", params={"sort": "title", "page": 2, "limit": 2})

    body = response.json()
    assert titles(response) == ["C", "D"]
    assert (body["page"], body["limit"], body["total"]) == (2, 2, 5)


def test_browse_skills_unsupported_sort_is_400(client: TestClient) -> None:
    response = client.get("/skills", params={"sort": "trending"})

    assert response.status_code == 400


@pytest.mark.parametrize(
    "params",
    [
        {"limit": 0},
        {"limit": 101},
        {"page": 0},
        {"sort": "bogus"},
        {"category_id": 0},
        {"category_id": "abc"},
        {"tag": "bad tag!"},
        {"tag": [f"tag{n}" for n in range(11)]},
    ],
)
def test_browse_skills_rejects_bad_params(client: TestClient, params: dict) -> None:
    response = client.get("/skills", params=params)

    assert response.status_code == 422


# tags and advanced discovery


def test_browse_skills_filters_by_repeated_tags(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    category = make_category(session)
    make_skill(session, user, category, title="Both", tags=["email", "ai"])
    make_skill(session, user, category, title="Email", tags=["email"])
    make_skill(session, user, category, title="Neither")

    one = client.get("/skills", params={"tag": "email", "sort": "title"})
    both = client.get("/skills", params=[("tag", "email"), ("tag", "ai")])

    assert titles(one) == ["Both", "Email"]
    assert titles(both) == ["Both"]
    assert both.json()["total"] == 1
    assert both.json()["data"][0]["tags"] == ["ai", "email"]


def test_browse_skills_normalizes_tag_filters(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    make_skill(session, user, make_category(session), tags=["code-review"])

    response = client.get("/skills", params={"tag": " Code Review "})

    assert response.json()["total"] == 1


def test_browse_skills_combines_search_category_tag_sort_and_page(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    writing = make_category(session, "Writing")
    coding = make_category(session, "Coding")
    for title in ["Email A", "Email B", "Email C"]:
        make_skill(session, user, writing, title=title, tags=["email", "tone"])
    make_skill(session, user, writing, title="Email D", tags=["email"])
    make_skill(session, user, coding, title="Email E", tags=["email", "tone"])
    make_skill(
        session, user, writing, title="Hidden", tags=["email", "tone"], is_public=False
    )

    params = {
        "search": "email",
        "category_id": writing.id,
        "tag": "tone",
        "sort": "title",
        "limit": 2,
    }
    first = client.get("/skills", params=params)
    second = client.get("/skills", params=params | {"page": 2})

    assert titles(first) == ["Email A", "Email B"]
    assert titles(second) == ["Email C"]
    assert first.json()["total"] == second.json()["total"] == 3


def test_browse_skills_search_matches_category_name_and_tag(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    make_skill(session, user, make_category(session, "Finance"), title="Budget")
    make_skill(
        session, user, make_category(session, "Writing"), title="Letter", tags=["career"]
    )

    assert titles(client.get("/skills", params={"search": "finance"})) == ["Budget"]
    assert titles(client.get("/skills", params={"search": "Career"})) == ["Letter"]


def test_browse_skills_sorts_by_rating_and_updated(
    client: TestClient, session: Session
) -> None:
    owner = make_user(session, "owner")
    rater = make_user(session, "rater")
    category = make_category(session)
    low = make_skill(session, owner, category, title="Low")
    high = make_skill(session, owner, category, title="High")
    make_skill(session, owner, category, title="Unrated")
    session.add_all(
        [
            Rating(skill_id=low.id, user_id=rater.id, value=2),
            Rating(skill_id=high.id, user_id=rater.id, value=5),
        ]
    )
    low.updated_at = datetime(2030, 1, 1, tzinfo=timezone.utc)
    session.commit()

    by_rating = client.get("/skills", params={"sort": "rating"})
    by_updated = client.get("/skills", params={"sort": "updated"})
    by_popular = client.get("/skills", params={"sort": "popular"})

    assert titles(by_rating) == ["High", "Low", "Unrated"]
    assert titles(by_updated)[0] == "Low"
    assert by_popular.status_code == 200
    assert set(titles(by_popular)[:2]) == {"High", "Low"}


def test_browse_skills_invalid_tag_explains_the_rule(client: TestClient) -> None:
    response = client.get("/skills", params={"tag": "c++"})

    assert response.status_code == 422
    error = response.json()["detail"][0]
    assert error["loc"] == ["query", "tag", 0]
    assert "letters, numbers, and single hyphens" in error["msg"]


def test_browse_tags_lists_public_tags_by_use(
    client: TestClient, session: Session
) -> None:
    user = make_user(session)
    category = make_category(session)
    make_skill(session, user, category, tags=["email", "ai"])
    make_skill(session, user, category, tags=["email"])
    make_skill(session, user, category, tags=["secret"], is_public=False)

    response = client.get("/tags")

    assert response.status_code == 200
    assert response.json() == [
        {"name": "email", "skill_count": 2},
        {"name": "ai", "skill_count": 1},
    ]
    assert len(client.get("/tags", params={"limit": 1}).json()) == 1


@pytest.mark.parametrize("limit", [0, 101])
def test_browse_tags_rejects_bad_limit(client: TestClient, limit: int) -> None:
    assert client.get("/tags", params={"limit": limit}).status_code == 422
