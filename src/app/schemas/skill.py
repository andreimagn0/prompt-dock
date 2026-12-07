from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator

from app.schemas.tag import MAX_TAGS_PER_SKILL, TagName, unique_tags
from app.schemas.user import UserPublic

# up to 10 tags, normalized ("Code Review" -> "code-review") with repeats dropped
SkillTags = Annotated[
    list[TagName],
    Field(max_length=MAX_TAGS_PER_SKILL),
    AfterValidator(unique_tags),
]

# create a new skill
# owner, version, and fork parent are set by the server, never by the client
class SkillCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1)
    content: str = Field(min_length=1)
    category_id: int
    is_public: bool = True
    tags: SkillTags = []

# edit a skill; only the fields sent are changed
class SkillUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, min_length=1)
    content: str | None = Field(default=None, min_length=1)
    category_id: int | None = None
    is_public: bool | None = None
    tags: SkillTags | None = None  # replaces every tag; [] removes them all

# what the API returns for one skill (detail view and each list item)
# lists fields explicitly so the owner's private user data is never included
class SkillResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True) # lets this read from a SQLAlchemy object
    id: int
    title: str
    description: str
    content: str
    current_version: int
    parent_skill_id: int | None
    user_id: int
    author: UserPublic = Field(validation_alias="user") # id and username, for bylines
    category_id: int
    is_public: bool
    tags: list[str] = [] # tag names, alphabetical
    average_rating: float | None = None # calculated from reviews, not stored
    created_at: datetime
    updated_at: datetime

    @field_validator("tags", mode="before")
    @classmethod
    def tag_names(cls, tags: list) -> list:
        # Skill.tags holds Tag rows; the API sends just their names
        return [getattr(tag, "name", tag) for tag in tags]

# one page of skills
class SkillList(BaseModel):
    data: list[SkillResponse]
    page: int
    limit: int
    total: int
