"""Tag names: how they are normalized and checked, and what the API returns."""

import re
from typing import Annotated

from pydantic import AfterValidator, BaseModel

from app.models.tag import TAG_NAME_MAX_LENGTH

MAX_TAGS_PER_SKILL = 10

_TAG_PATTERN = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


def normalize_tag(value: str) -> str:
    """Lowercase a tag and join its words with hyphens: " Code Review " -> "code-review".

    Raises ValueError (a 422 from FastAPI) for anything that is still not
    letters, numbers, and single hyphens, or is too long.
    """

    name = re.sub(r"[\s_]+", "-", value.strip().lower())
    if not name:
        raise ValueError("Tags cannot be empty.")
    if len(name) > TAG_NAME_MAX_LENGTH:
        raise ValueError(
            f"Tags must be {TAG_NAME_MAX_LENGTH} characters or fewer."
        )
    if not _TAG_PATTERN.fullmatch(name):
        raise ValueError(
            "Tags can only use letters, numbers, and single hyphens between words."
        )
    return name


def unique_tags(names: list[str]) -> list[str]:
    """Drop repeats, keeping the first one, so "AI, ai" counts as one tag."""

    return list(dict.fromkeys(names))


# a tag as a request field or query value; normalized before the route sees it
TagName = Annotated[str, AfterValidator(normalize_tag)]


# GET /tags: a tag and how many public skills use it
class TagCount(BaseModel):
    name: str
    skill_count: int
