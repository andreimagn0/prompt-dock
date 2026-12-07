"""Database operations for skills: discovery and management."""

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models import Category, Fork, Rating, SavedSkill, Skill, Tag
from app.repository.tag import get_or_create_tags
from app.schemas.skill import SkillCreate, SkillUpdate

# Per-skill numbers for the rating and popular sorts, worked out in the query
# so they are always current. Each one is a subquery on the skill's own rows.
_average_rating = (
    select(func.avg(Rating.value))
    .where(Rating.skill_id == Skill.id)
    .scalar_subquery()
)
_rating_count = (
    select(func.count(Rating.id))
    .where(Rating.skill_id == Skill.id)
    .scalar_subquery()
)
_save_count = (
    select(func.count(SavedSkill.id))
    .where(SavedSkill.skill_id == Skill.id)
    .scalar_subquery()
)
_fork_count = (
    select(func.count(Fork.id))
    .where(Fork.original_skill_id == Skill.id)
    .scalar_subquery()
)
# popular = saves + ratings + forks, each one counting the same
_popularity = _save_count + _rating_count + _fork_count

# Every sort ends with Skill.id, so skills that tie keep the same order on
# every request and never move between pages.
SORTS = {
    "newest": (Skill.created_at.desc(), Skill.id.desc()),
    "oldest": (Skill.created_at.asc(), Skill.id.asc()),
    "title": (Skill.title.asc(), Skill.id.asc()),
    "updated": (Skill.updated_at.desc(), Skill.id.desc()),
    # unrated skills go last; more ratings wins a tie on the average
    "rating": (
        _average_rating.desc().nulls_last(),
        _rating_count.desc(),
        Skill.created_at.desc(),
        Skill.id.desc(),
    ),
    "popular": (_popularity.desc(), Skill.created_at.desc(), Skill.id.desc()),
}


def get_skill(db: Session, skill_id: int) -> Skill | None:
    """Return one skill of any visibility, or None if it doesn't exist."""

    return db.get(Skill, skill_id)


def list_public_skills(
    db: Session,
    *,
    search: str | None = None,
    category_id: int | None = None,
    tags: list[str] | None = None,
    user_id: int | None = None,
    sort: str = "newest",
    page: int = 1,
    limit: int | None = 10,
) -> tuple[list[Skill], int]:
    """Return one page of public skills and the total number that match.

    search matches the title, description, category name, or a tag name.
    Every filter given must match, and a skill must have all of the tags.
    Tags must already be normalized (see app.schemas.tag).
    limit=None returns every match with no paging.
    """

    if sort not in SORTS:
        raise ValueError(f"Unsupported sort: {sort}")

    filters = [Skill.is_public.is_(True)]
    if search:
        pattern = f"%{search}%"
        filters.append(
            or_(
                Skill.title.ilike(pattern),
                Skill.description.ilike(pattern),
                Skill.category.has(Category.name.ilike(pattern)),
                Skill.tags.any(Tag.name.ilike(pattern)),
            )
        )
    if category_id is not None:
        filters.append(Skill.category_id == category_id)
    for tag in tags or []:
        filters.append(Skill.tags.any(Tag.name == tag))
    if user_id is not None:
        filters.append(Skill.user_id == user_id)

    return _page_of_skills(db, filters, sort=sort, page=page, limit=limit)


def list_user_skills(
    db: Session, user_id: int, *, page: int = 1, limit: int = 10
) -> tuple[list[Skill], int]:
    """Return one page of a user's own skills, public and private, newest first.

    Includes private skills, so only call this for the logged-in owner.
    """

    return _page_of_skills(
        db, [Skill.user_id == user_id], sort="newest", page=page, limit=limit
    )


def _page_of_skills(
    db: Session, filters: list, *, sort: str, page: int, limit: int | None
) -> tuple[list[Skill], int]:
    total = db.scalar(select(func.count()).select_from(Skill).where(*filters))
    query = (
        select(Skill)
        .options(
            selectinload(Skill.user),
            selectinload(Skill.ratings),
            selectinload(Skill.tags),
        )
        .where(*filters)
        .order_by(*SORTS[sort])
    )
    if limit is not None:
        query = query.offset((page - 1) * limit).limit(limit)
    return list(db.scalars(query)), total


def create_skill(db: Session, data: SkillCreate, user_id: int) -> Skill:
    """Save a new skill owned by user_id."""

    fields = data.model_dump(exclude={"tags"})
    skill = Skill(**fields, user_id=user_id, tags=get_or_create_tags(db, data.tags))
    db.add(skill)
    db.commit()
    db.refresh(skill)
    return skill


def update_skill(db: Session, skill: Skill, data: SkillUpdate) -> Skill:
    """Apply only the fields that were sent, and bump the version number.

    Sent tags replace the skill's tags; tags left out (or null) stay as they are.
    """

    changes = data.model_dump(exclude_unset=True)
    tags = changes.pop("tags", None)
    for field, value in changes.items():
        setattr(skill, field, value)
    if tags is not None:
        skill.tags = get_or_create_tags(db, tags)
    skill.current_version += 1
    db.commit()
    db.refresh(skill)
    return skill


def delete_skill(db: Session, skill: Skill) -> None:
    """Delete a skill. Its forks stay, with parent_skill_id set to null."""

    db.delete(skill)
    db.commit()
