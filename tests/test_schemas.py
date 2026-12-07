import re
from datetime import datetime, timezone

import pytest
from pydantic import ValidationError

from app.models import Category, Skill, Tag, User
from app.schemas.category import CategoryResponse, CategoryWithSkills
from app.schemas.skill import SkillCreate, SkillList, SkillResponse, SkillUpdate
from app.schemas.tag import normalize_tag

NOW = datetime(2026, 10, 21, tzinfo=timezone.utc)

SKILL_KEYS = {
    "id",
    "title",
    "description",
    "content",
    "current_version",
    "parent_skill_id",
    "user_id",
    "author",
    "category_id",
    "is_public",
    "tags",
    "average_rating",
    "created_at",
    "updated_at",
}


def make_skill() -> Skill:
    owner = User(
        id=1,
        username="andrei",
        email="andrei@example.com",
        password_hash="hashed",
        created_at=NOW,
    )
    return Skill(
        id=1,
        title="Summarize",
        description="Summarizes text",
        content="Summarize the following:",
        current_version=1,
        is_public=True,
        user_id=1,
        category_id=1,
        parent_skill_id=None,
        created_at=NOW,
        updated_at=NOW,
        user=owner,
    )


def test_skill_create_defaults_to_public() -> None:
    skill = SkillCreate(
        title="Summarize",
        description="Summarizes text",
        content="Summarize the following:",
        category_id=1,
    )

    assert skill.is_public is True


def test_skill_create_requires_content() -> None:
    with pytest.raises(ValidationError):
        SkillCreate(title="Summarize", description="Summarizes text", category_id=1)


def test_skill_create_rejects_long_title() -> None:
    with pytest.raises(ValidationError):
        SkillCreate(
            title="x" * 101,
            description="Summarizes text",
            content="Summarize the following:",
            category_id=1,
        )


def test_skill_create_ignores_client_owner() -> None:
    skill = SkillCreate(
        title="Summarize",
        description="Summarizes text",
        content="Summarize the following:",
        category_id=1,
        user_id=99,
    )

    assert "user_id" not in skill.model_dump()


def test_skill_update_only_dumps_fields_sent() -> None:
    update = SkillUpdate(title="New title")

    assert update.model_dump(exclude_unset=True) == {"title": "New title"}


def test_skill_response_excludes_private_fields() -> None:
    data = SkillResponse.model_validate(make_skill()).model_dump()

    assert set(data) == SKILL_KEYS
    assert data["average_rating"] is None
    assert data["author"]["username"] == "andrei"
    assert "andrei@example.com" not in str(data)
    assert "hashed" not in str(data)


def test_category_response_reads_from_model() -> None:
    category = Category(id=1, name="Writing", description=None)

    data = CategoryResponse.model_validate(category).model_dump()

    assert data == {"id": 1, "name": "Writing", "description": None}


def test_category_with_skills_includes_skills() -> None:
    detail = CategoryWithSkills(
        id=1,
        name="Writing",
        description=None,
        skills=[SkillResponse.model_validate(make_skill())],
    )

    assert [skill.title for skill in detail.skills] == ["Summarize"]


def test_skill_list_holds_page_info() -> None:
    page = SkillList(
        data=[SkillResponse.model_validate(make_skill())],
        page=1,
        limit=10,
        total=1,
    )

    assert page.model_dump(include={"page", "limit", "total"}) == {
        "page": 1,
        "limit": 10,
        "total": 1,
    }
    assert len(page.data) == 1


# tags


def skill_create(**overrides) -> SkillCreate:
    fields = {
        "title": "Summarize",
        "description": "Summarizes text",
        "content": "Summarize the following:",
        "category_id": 1,
    }
    return SkillCreate(**(fields | overrides))


def test_skill_create_has_no_tags_by_default() -> None:
    assert skill_create().tags == []


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("python", "python"),
        ("  Python ", "python"),
        ("Code Review", "code-review"),
        ("code_review", "code-review"),
        ("multi   word\ttag", "multi-word-tag"),
        ("GPT4", "gpt4"),
        ("x" * 30, "x" * 30),
    ],
)
def test_normalize_tag(raw: str, expected: str) -> None:
    assert normalize_tag(raw) == expected


@pytest.mark.parametrize(
    ("raw", "message"),
    [
        ("", "Tags cannot be empty."),
        ("   ", "Tags cannot be empty."),
        ("x" * 31, "Tags must be 30 characters or fewer."),
        ("c++", "Tags can only use letters, numbers, and single hyphens"),
        ("node.js", "Tags can only use letters, numbers, and single hyphens"),
        ("-leading", "Tags can only use letters, numbers, and single hyphens"),
        ("double--hyphen", "Tags can only use letters, numbers, and single hyphens"),
        ("<script>", "Tags can only use letters, numbers, and single hyphens"),
    ],
)
def test_normalize_tag_rejects_bad_tags(raw: str, message: str) -> None:
    with pytest.raises(ValueError, match=re.escape(message)):
        normalize_tag(raw)


def test_skill_create_normalizes_and_dedupes_tags() -> None:
    skill = skill_create(tags=["AI", " Code Review", "ai", "code-review", "email"])

    assert skill.tags == ["ai", "code-review", "email"]


def test_skill_create_rejects_invalid_tag_with_its_position() -> None:
    with pytest.raises(ValidationError) as error:
        skill_create(tags=["ok", "not ok!"])

    assert error.value.errors()[0]["loc"] == ("tags", 1)


def test_skill_create_allows_ten_tags_but_not_eleven() -> None:
    assert len(skill_create(tags=[f"tag{n}" for n in range(10)]).tags) == 10

    with pytest.raises(ValidationError):
        skill_create(tags=[f"tag{n}" for n in range(11)])


def test_skill_create_rejects_tags_that_are_not_a_list() -> None:
    with pytest.raises(ValidationError):
        skill_create(tags="python")


def test_skill_update_only_dumps_tags_when_sent() -> None:
    assert "tags" not in SkillUpdate(title="New").model_dump(exclude_unset=True)
    assert SkillUpdate(tags=[]).model_dump(exclude_unset=True) == {"tags": []}
    assert SkillUpdate(tags=["Email", "email"]).tags == ["email"]


def test_skill_update_rejects_invalid_tags() -> None:
    with pytest.raises(ValidationError):
        SkillUpdate(tags=["no spaces allowed?"])
    with pytest.raises(ValidationError):
        SkillUpdate(tags=[f"tag{n}" for n in range(11)])


def test_skill_response_lists_tag_names() -> None:
    skill = make_skill()
    skill.tags = [Tag(name="email"), Tag(name="writing")]

    data = SkillResponse.model_validate(skill).model_dump()

    assert data["tags"] == ["email", "writing"]
