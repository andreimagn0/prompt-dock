
"""Request and response schemas for community features."""

from datetime import datetime
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, StrictInt, model_validator

from app.schemas.skill import SkillResponse
from app.schemas.user import UserPublic


class SkillVersionCreate(BaseModel):
    version_number: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=100)
    description: str | None = None
    content: str | None = None


class SkillVersionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    skill_id: int
    version_number: int
    title: str
    description: str | None
    content: str | None
    created_by: int
    created_at: datetime


class ForkCreate(BaseModel):
    """Fork a skill.

    Send only original_skill_id and the server creates the copy and the fork
    record in one transaction. Sending forked_skill_id as well links a skill
    the user already created and owns (the older two-step flow).
    """

    original_skill_id: int = Field(gt=0)
    forked_skill_id: int | None = Field(default=None, gt=0)

    @model_validator(mode="after")
    def not_a_fork_of_itself(self) -> Self:
        if self.forked_skill_id == self.original_skill_id:
            raise ValueError("A skill cannot be a fork of itself.")
        return self


class ForkResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    original_skill_id: int
    forked_skill_id: int
    user_id: int
    created_at: datetime


class ForkedSkillResponse(BaseModel):
    """Public information about a forked skill and its author."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    content: str
    current_version: int
    is_public: bool
    average_rating: float | None = None
    created_at: datetime
    author: UserPublic = Field(validation_alias="user")


class CommentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)


class CommentUpdate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)


class CommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    skill_id: int
    user_id: int
    content: str
    created_at: datetime
    updated_at: datetime


class RatingCreate(BaseModel):
    # strict: reject "4", 4.0, and true instead of coercing them to an integer
    value: StrictInt = Field(ge=1, le=5)


class RatingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    skill_id: int
    user_id: int
    value: int
    created_at: datetime
    updated_at: datetime


class SavedSkillCreate(BaseModel):
    skill_id: int = Field(gt=0)


class SavedSkillResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    skill_id: int
    created_at: datetime
    skill: SkillResponse
