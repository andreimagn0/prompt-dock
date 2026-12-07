from typing import Annotated

from fastapi import APIRouter, Query

from app.core.dependencies import DbSession
from app.repository.tag import list_popular_tags
from app.schemas.tag import TagCount

router = APIRouter()


# GET /tags: tags used by public skills, most used first (then by name)
# tags only on private skills are left out so they don't reveal those skills

@router.get("/tags")
def browse_tags(
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> list[TagCount]:
    return [
        TagCount(name=name, skill_count=count)
        for name, count in list_popular_tags(db, limit=limit)
    ]
