"""The presentation seed: idempotency, relationships, and leaving user data alone."""

from collections.abc import Generator
from types import SimpleNamespace

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session, sessionmaker

import app.seed as seed_module
from app.core.auth import verify_password
from app.core.database import Base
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
from app.seed import DEV_PASSWORD, seed

MODELS = [
    Category,
    Comment,
    Fork,
    Rating,
    SavedSkill,
    Skill,
    SkillVersion,
    Tag,
    User,
]


@pytest.fixture
def session(tmp_path) -> Generator[Session, None, None]:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'seed_test.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()
    yield db
    db.close()
    engine.dispose()


def counts(db: Session) -> dict[str, int]:
    return {
        model.__tablename__: db.scalar(select(func.count()).select_from(model))
        for model in MODELS
    }


def skill(db: Session, title: str) -> Skill:
    return db.scalars(select(Skill).filter_by(title=title)).one()


def user(db: Session, username: str) -> User:
    return db.scalars(select(User).filter_by(username=username)).one()


def test_second_run_creates_nothing(session: Session) -> None:
    first = seed(session)
    after_first = counts(session)

    second = seed(session)

    assert sum(first.values()) > 0
    assert sum(second.values()) == 0
    assert counts(session) == after_first
    # what the first run reports matches what is in the database
    assert dict(first) == after_first


def test_seed_covers_every_feature(session: Session) -> None:
    seed(session)
    c = counts(session)

    assert c["users"] >= 2
    assert c["categories"] >= 2
    assert c["forks"] >= 1
    assert c["ratings"] >= 2
    assert c["saved_skills"] >= 1
    assert c["comments"] >= 1
    assert c["skill_versions"] >= 2
    assert c["tags"] >= 3

    public = session.scalar(select(func.count()).where(Skill.is_public.is_(True)))
    private = session.scalar(select(func.count()).where(Skill.is_public.is_(False)))
    assert public >= 3
    assert private >= 1

    raters = session.scalar(select(func.count(func.distinct(Rating.user_id))))
    assert raters >= 2


def test_passwords_are_hashed(session: Session) -> None:
    seed(session)

    for account in session.scalars(select(User)):
        assert account.password_hash != DEV_PASSWORD
        assert DEV_PASSWORD not in account.password_hash
        assert verify_password(DEV_PASSWORD, account.password_hash)


def test_forks_point_at_their_originals(session: Session) -> None:
    seed(session)

    forks = session.scalars(select(Fork)).all()
    assert forks
    for fork in forks:
        copy = fork.forked_skill
        original = fork.original_skill
        assert copy.parent_skill_id == original.id
        assert fork.user_id == copy.user_id
        assert copy.user_id != original.user_id
        assert copy.category_id == original.category_id

    # the unchanged copy uses the same title format as the fork endpoint
    plain = skill(session, "Tone control for emails (Fork)")
    assert plain.parent_skill.title == "Tone control for emails"
    assert plain.content == plain.parent_skill.content
    assert plain.user.username == "carol"


def test_skills_are_tagged_and_forks_copy_their_tags(session: Session) -> None:
    seed(session)

    assert [t.name for t in skill(session, "Code review checklist").tags] == [
        "checklist",
        "code-review",
        "debugging",
    ]
    # several skills share a tag, so filtering by it shows more than one
    beginner = session.scalars(select(Tag).filter_by(name="beginner")).one()
    assert len(beginner.skills) >= 3

    plain = skill(session, "Tone control for emails (Fork)")
    assert plain.tags == plain.parent_skill.tags


def test_removed_tags_are_not_added_back(session: Session) -> None:
    seed(session)
    budget = skill(session, "Budget my month")
    budget.tags = []
    session.commit()

    seed(session)
    session.expire_all()

    assert skill(session, "Budget my month").tags == []


def test_versions_match_the_skill(session: Session) -> None:
    seed(session)

    review = skill(session, "Code review checklist")
    versions = sorted(review.versions, key=lambda v: v.version_number)

    assert [v.version_number for v in versions] == [1, 2, 3]
    assert review.current_version == 3
    assert versions[-1].content == review.content
    assert all(v.created_by == review.user_id for v in versions)


def test_community_records_respect_ownership_and_visibility(session: Session) -> None:
    seed(session)

    for rating in session.scalars(select(Rating)):
        assert rating.user_id != rating.skill.user_id
        assert 1 <= rating.value <= 5
        assert rating.skill.is_public

    for saved in session.scalars(select(SavedSkill)):
        assert saved.skill.is_public or saved.skill.user_id == saved.user_id

    private = skill(session, "Interview prep coach")
    assert not private.is_public
    assert private.user.username == "alice"
    assert not private.ratings and not private.comments and not private.saved_by

    assert skill(session, "Code review checklist").average_rating == 5


def test_existing_user_data_is_not_overwritten(session: Session) -> None:
    seed(session)

    # a user changes their password, edits a seeded skill, re-rates one,
    # and adds their own skill
    alice = user(session, "alice")
    alice.password_hash = "changed-by-user"
    budget = skill(session, "Budget my month")
    budget.description = "My own description"
    bob_rating = session.scalars(
        select(Rating).where(
            Rating.user_id == user(session, "bob").id,
            Rating.skill_id == skill(session, "Plan 5 dinners from my fridge").id,
        )
    ).one()
    bob_rating.value = 1
    session.add(
        Skill(
            title="Alice's own skill",
            description="Made in the app",
            content="Prompt",
            user_id=alice.id,
            category_id=budget.category_id,
        )
    )
    session.commit()
    before = counts(session)

    seed(session)
    session.expire_all()

    assert counts(session) == before
    assert user(session, "alice").password_hash == "changed-by-user"
    assert skill(session, "Budget my month").description == "My own description"
    assert session.get(Rating, bob_rating.id).value == 1
    assert skill(session, "Alice's own skill").user.username == "alice"


def test_same_titled_user_skill_is_not_turned_into_a_fork(session: Session) -> None:
    # carol already has her own skill with the title the fork would use
    carol = User(username="carol", email="carol@example.com", password_hash="x")
    category = Category(name="Mine")
    session.add_all([carol, category])
    session.flush()
    own = Skill(
        title="Tone control for emails (Fork)",
        description="Mine",
        content="Mine",
        user_id=carol.id,
        category_id=category.id,
    )
    session.add(own)
    session.commit()

    seed(session)

    assert own.parent_skill_id is None
    assert session.scalars(
        select(Fork).where(Fork.forked_skill_id == own.id)
    ).first() is None
    assert own.description == "Mine"
    assert own.tags == []


def test_seed_is_skipped_outside_development(monkeypatch, capsys) -> None:
    def fail(*args, **kwargs):
        raise AssertionError("seed must not touch the database in production")

    monkeypatch.setattr(
        seed_module,
        "settings",
        SimpleNamespace(is_local=False, environment="production"),
    )
    monkeypatch.setattr(seed_module, "SessionLocal", fail)
    monkeypatch.setattr(seed_module.Base.metadata, "create_all", fail)

    seed_module.main()

    assert "Seed skipped" in capsys.readouterr().out
