"""Request and response shapes for collections."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, StringConstraints

from app.schemas.skill import SkillResponse

# spaces around the name are trimmed first, so "   " counts as empty
CollectionName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)
]


class CollectionCreate(BaseModel):
    name: CollectionName


class CollectionSummary(BaseModel):
    id: int
    name: str
    created_at: datetime
    skill_ids: list[int]  # only skills the owner can still see


class CollectionDetail(BaseModel):
    id: int
    name: str
    created_at: datetime
    skills: list[SkillResponse]  # newest added first
