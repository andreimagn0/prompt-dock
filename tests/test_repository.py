from collections.abc import Generator
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import Session, sessionmaker

from app.core.database import Base
from app.models import Category, Fork, Rating, SavedSkill, Skill, Tag, User
from app.repository.category import get_category, list_categories
from app.repository.skill import (
    create_skill,
    delete_skill,
    get_skill,
    list_public_skills,
    update_skill,
)
from app.repository.tag import get_or_create_tags, list_popular_tags
from app.schemas.skill import SkillCreate, SkillResponse, SkillUpdate


@pytest.fixture
def session(tmp_path) -> Generator[Session, None, None]:
    temp_engine = create_engine(f"sqlite:///{tmp_path / 'test.db'}")
    Base.metadata.create_all(temp_engine)

    session = sessionmaker(bind=temp_engine)()
    yield session

    session.close()
    temp_engine.dispose()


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


def new_skill(
    session: Session,
    user: User,
    category: Category,
    title: str = "Summarize",
    description: str = "Summarizes text",
    is_public: bool = True,
    tags: list[str] | None = None,
) -> Skill:
    data = SkillCreate(
        title=title,
        description=description,
        content="Prompt text",
        category_id=category.id,
        is_public=is_public,
        tags=tags or [],
    )
    return create_skill(session, data, user_id=user.id)


def test_list_categories_sorted_by_name(session: Session) -> None:
    make_category(session, "Writing")
    make_category(session, "Coding")

    assert [c.name for c in list_categories(session)] == ["Coding", "Writing"]


def test_get_category_unknown_returns_none(session: Session) -> None:
    assert get_category(session, 999) is None


def test_create_skill_sets_owner_and_version(session: Session) -> None:
    user = make_user(session)
    skill = new_skill(session, user, make_category(session))

    assert skill.id is not None
    assert skill.user_id == user.id
    assert skill.current_version == 1
    assert get_skill(session, skill.id) is skill


def test_get_skill_unknown_returns_none(session: Session) -> None:
    assert get_skill(session, 999) is None


def test_list_public_skills_hides_private(session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    new_skill(session, user, category, title="Public")
    new_skill(session, user, category, title="Private", is_public=False)

    skills, total = list_public_skills(session)

    assert [s.title for s in skills] == ["Public"]
    assert total == 1


def test_list_public_skills_search(session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    new_skill(session, user, category, title="Email writer")
    new_skill(session, user, category, title="Bug finder", description="Reads EMAIL logs")
    new_skill(session, user, category, title="Recipe helper", description="Cooking")

    skills, total = list_public_skills(session, search="email", sort="title")

    assert [s.title for s in skills] == ["Bug finder", "Email writer"]
    assert total == 2


def test_list_public_skills_filters(session: Session) -> None:
    andrei = make_user(session, "andrei")
    fadi = make_user(session, "fadi")
    writing = make_category(session, "Writing")
    coding = make_category(session, "Coding")
    new_skill(session, andrei, writing, title="A")
    new_skill(session, andrei, coding, title="B")
    new_skill(session, fadi, coding, title="C")

    by_category, _ = list_public_skills(session, category_id=coding.id, sort="title")
    by_user, _ = list_public_skills(session, user_id=andrei.id, sort="title")

    assert [s.title for s in by_category] == ["B", "C"]
    assert [s.title for s in by_user] == ["A", "B"]


def test_list_public_skills_sorts(session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    for title in ["B", "C", "A"]:
        new_skill(session, user, category, title=title)

    newest, _ = list_public_skills(session, sort="newest")
    oldest, _ = list_public_skills(session, sort="oldest")
    by_title, _ = list_public_skills(session, sort="title")

    assert [s.title for s in newest] == ["A", "C", "B"]
    assert [s.title for s in oldest] == ["B", "C", "A"]
    assert [s.title for s in by_title] == ["A", "B", "C"]


def test_list_public_skills_pages(session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    for title in ["A", "B", "C", "D", "E"]:
        new_skill(session, user, category, title=title)

    skills, total = list_public_skills(session, sort="title", page=2, limit=2)

    assert [s.title for s in skills] == ["C", "D"]
    assert total == 5


def test_list_public_skills_rejects_unknown_sort(session: Session) -> None:
    with pytest.raises(ValueError):
        list_public_skills(session, sort="trending")


def test_update_skill_changes_only_sent_fields(session: Session) -> None:
    skill = new_skill(session, make_user(session), make_category(session))

    update_skill(session, skill, SkillUpdate(title="New title"))

    assert skill.title == "New title"
    assert skill.description == "Summarizes text"
    assert skill.current_version == 2


def test_delete_skill_keeps_forks(session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    original = new_skill(session, user, category, title="Original")
    fork = Skill(
        title="Fork",
        description="Copy",
        content="Prompt text",
        user_id=user.id,
        category_id=category.id,
        parent_skill_id=original.id,
    )
    session.add(fork)
    session.commit()

    delete_skill(session, original)

    assert get_skill(session, original.id) is None
    assert get_skill(session, fork.id).parent_skill_id is None


def test_list_public_skills_loads_authors_ratings_and_tags_together(
    session: Session,
) -> None:
    category = make_category(session)
    for name in ("ana", "ben", "cai", "dee"):
        new_skill(
            session,
            make_user(session, name),
            category,
            title=f"{name} skill",
            tags=[name, "shared"],
        )
    session.expire_all()

    statements = []
    engine = session.get_bind()

    def record(conn, cursor, statement, *args) -> None:
        statements.append(statement)

    event.listen(engine, "before_cursor_execute", record)
    try:
        skills, _ = list_public_skills(session)
        data = [SkillResponse.model_validate(skill).model_dump() for skill in skills]
    finally:
        event.remove(engine, "before_cursor_execute", record)

    assert {item["author"]["username"] for item in data} == {"ana", "ben", "cai", "dee"}
    assert {tuple(item["tags"]) for item in data} == {
        ("ana", "shared"),
        ("ben", "shared"),
        ("cai", "shared"),
        ("dee", "shared"),
    }
    # count, skills, then one query each for authors, ratings, and tags
    assert len(statements) == 5


# tags


def tag_names(skill: Skill) -> list[str]:
    return [tag.name for tag in skill.tags]


def tag_count(session: Session) -> int:
    return session.scalar(select(func.count()).select_from(Tag))


def test_create_skill_saves_tags_alphabetically(session: Session) -> None:
    skill = new_skill(
        session, make_user(session), make_category(session), tags=["Writing", "ai"]
    )

    assert tag_names(skill) == ["ai", "writing"]


def test_skills_share_one_row_per_tag(session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    new_skill(session, user, category, title="A", tags=["email", "ai"])
    new_skill(session, user, category, title="B", tags=["EMAIL"])

    assert tag_count(session) == 2


def test_get_or_create_tags_reuses_existing_rows(session: Session) -> None:
    existing = get_or_create_tags(session, ["email"])
    session.commit()

    tags = get_or_create_tags(session, ["writing", "email"])
    session.commit()

    assert [tag.name for tag in tags] == ["writing", "email"]
    assert tags[1].id == existing[0].id
    assert tag_count(session) == 2
    assert get_or_create_tags(session, []) == []


def test_update_skill_replaces_tags_only_when_sent(session: Session) -> None:
    skill = new_skill(
        session, make_user(session), make_category(session), tags=["a", "b"]
    )

    update_skill(session, skill, SkillUpdate(title="Renamed"))
    assert tag_names(skill) == ["a", "b"]

    update_skill(session, skill, SkillUpdate(tags=["b", "c"]))
    assert tag_names(skill) == ["b", "c"]
    assert skill.current_version == 3

    update_skill(session, skill, SkillUpdate(tags=[]))
    assert tag_names(skill) == []
    # the unused tags stay for other skills to reuse
    assert tag_count(session) == 3


def test_deleting_skill_keeps_tags_used_elsewhere(session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    gone = new_skill(session, user, category, title="Gone", tags=["email"])
    kept = new_skill(session, user, category, title="Kept", tags=["email"])

    delete_skill(session, gone)
    session.expire_all()

    assert tag_names(get_skill(session, kept.id)) == ["email"]


def test_list_public_skills_filters_by_every_tag(session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    new_skill(session, user, category, title="Both", tags=["email", "ai"])
    new_skill(session, user, category, title="Email only", tags=["email"])
    new_skill(session, user, category, title="AI only", tags=["ai"])
    new_skill(
        session, user, category, title="Hidden", tags=["email", "ai"], is_public=False
    )

    one, one_total = list_public_skills(session, tags=["email"], sort="title")
    both, both_total = list_public_skills(session, tags=["email", "ai"], sort="title")
    unknown, unknown_total = list_public_skills(session, tags=["nope"])

    assert [s.title for s in one] == ["Both", "Email only"]
    assert one_total == 2
    assert [s.title for s in both] == ["Both"]
    assert both_total == 1
    assert (unknown, unknown_total) == ([], 0)


def test_list_public_skills_search_matches_category_and_tag(session: Session) -> None:
    user = make_user(session)
    finance = make_category(session, "Finance")
    writing = make_category(session, "Writing")
    new_skill(session, user, finance, title="Monthly plan")
    new_skill(session, user, writing, title="Cover letter", tags=["job-search"])
    new_skill(session, user, writing, title="Poem")

    by_category, _ = list_public_skills(session, search="finan")
    by_tag, _ = list_public_skills(session, search="JOB")

    assert [s.title for s in by_category] == ["Monthly plan"]
    assert [s.title for s in by_tag] == ["Cover letter"]


def test_list_public_skills_combines_search_category_and_tags(session: Session) -> None:
    user = make_user(session)
    writing = make_category(session, "Writing")
    coding = make_category(session, "Coding")
    new_skill(session, user, writing, title="Email writer", tags=["email", "tone"])
    new_skill(session, user, writing, title="Email summary", tags=["email"])
    new_skill(session, user, coding, title="Email parser", tags=["email", "tone"])
    new_skill(session, user, writing, title="Tone fixer", tags=["tone"])

    skills, total = list_public_skills(
        session, search="email", category_id=writing.id, tags=["tone"]
    )

    assert [s.title for s in skills] == ["Email writer"]
    assert total == 1


def set_times(session: Session, skills: list[Skill], field: str) -> None:
    """Give each skill a time one day after the one before it."""

    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    for offset, skill in enumerate(skills):
        setattr(skill, field, start + timedelta(days=offset))
    session.commit()


def test_list_public_skills_sorts_by_recently_updated(session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    a, b, c = (new_skill(session, user, category, title=t) for t in "ABC")
    set_times(session, [b, c, a], "updated_at")

    skills, _ = list_public_skills(session, sort="updated")

    assert [s.title for s in skills] == ["A", "C", "B"]


def test_list_public_skills_sorts_by_highest_rating(session: Session) -> None:
    owner = make_user(session, "owner")
    raters = [make_user(session, f"rater{n}") for n in range(3)]
    category = make_category(session)
    skills = {
        title: new_skill(session, owner, category, title=title)
        for title in ["Unrated", "Low", "High", "High twice"]
    }
    set_times(session, list(skills.values()), "created_at")
    session.add_all(
        [
            Rating(skill_id=skills["Low"].id, user_id=raters[0].id, value=2),
            Rating(skill_id=skills["High"].id, user_id=raters[0].id, value=5),
            Rating(skill_id=skills["High twice"].id, user_id=raters[0].id, value=5),
            Rating(skill_id=skills["High twice"].id, user_id=raters[1].id, value=5),
        ]
    )
    session.commit()

    result, _ = list_public_skills(session, sort="rating")

    # same average: more ratings first; unrated skills always last
    assert [s.title for s in result] == ["High twice", "High", "Low", "Unrated"]


def test_list_public_skills_sorts_by_popularity(session: Session) -> None:
    owner = make_user(session, "owner")
    fans = [make_user(session, f"fan{n}") for n in range(3)]
    category = make_category(session)
    quiet, saved, busy, tied = (
        new_skill(session, owner, category, title=t)
        for t in ["Quiet", "Saved", "Busy", "Tied newer"]
    )
    set_times(session, [quiet, saved, busy, tied], "created_at")
    copy = new_skill(session, fans[2], category, title="Copy", is_public=False)
    session.add_all(
        [
            SavedSkill(skill_id=saved.id, user_id=fans[0].id),
            SavedSkill(skill_id=busy.id, user_id=fans[0].id),
            Rating(skill_id=busy.id, user_id=fans[1].id, value=1),
            Fork(
                original_skill_id=busy.id, forked_skill_id=copy.id, user_id=fans[2].id
            ),
            SavedSkill(skill_id=tied.id, user_id=fans[1].id),
        ]
    )
    session.commit()

    result, _ = list_public_skills(session, sort="popular")

    # busy: 1 save + 1 rating + 1 fork; saved and tied: 1 save each, newer first
    assert [s.title for s in result] == ["Busy", "Tied newer", "Saved", "Quiet"]


@pytest.mark.parametrize(
    "sort", ["newest", "oldest", "title", "updated", "rating", "popular"]
)
def test_every_sort_pages_through_ties_without_repeats(
    session: Session, sort: str
) -> None:
    user = make_user(session)
    category = make_category(session)
    same_time = datetime(2026, 1, 1, tzinfo=timezone.utc)
    for _ in range(7):
        skill = new_skill(session, user, category, title="Same")
        skill.created_at = skill.updated_at = same_time
    session.commit()

    everything, total = list_public_skills(session, sort=sort, limit=None)
    paged = []
    for page in range(1, 4):
        skills, _ = list_public_skills(session, sort=sort, page=page, limit=3)
        paged.extend(skills)

    assert total == 7
    assert [s.id for s in paged] == [s.id for s in everything]
    assert len({s.id for s in paged}) == 7


def test_list_popular_tags_counts_public_skills_only(session: Session) -> None:
    user = make_user(session)
    category = make_category(session)
    new_skill(session, user, category, tags=["email", "ai"])
    new_skill(session, user, category, tags=["email", "beta"])
    new_skill(session, user, category, tags=["email", "secret"], is_public=False)
    get_or_create_tags(session, ["unused"])
    session.commit()

    assert list_popular_tags(session) == [("email", 2), ("ai", 1), ("beta", 1)]
    assert list_popular_tags(session, limit=2) == [("email", 2), ("ai", 1)]
