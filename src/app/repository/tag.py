"""Database operations for tags."""

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as postgresql_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.models import Skill, Tag
from app.models.tag import skill_tags

_INSERTS = {"postgresql": postgresql_insert, "sqlite": sqlite_insert}


def get_or_create_tags(db: Session, names: list[str]) -> list[Tag]:
    """Return a Tag row for each name, adding the ones that don't exist yet.

    Names must already be normalized (see app.schemas.tag). The insert skips
    names that already exist, so two requests adding the same new tag at
    once both succeed instead of one failing on the unique constraint.
    Nothing is committed; the caller's commit saves the new tags.
    """

    if not names:
        return []

    insert = _INSERTS[db.get_bind().dialect.name]
    db.execute(
        insert(Tag)
        .values([{"name": name} for name in names])
        .on_conflict_do_nothing(index_elements=["name"])
    )
    by_name = {
        tag.name: tag for tag in db.scalars(select(Tag).where(Tag.name.in_(names)))
    }
    return [by_name[name] for name in names]


def list_popular_tags(db: Session, limit: int = 20) -> list[tuple[str, int]]:
    """Return (name, public skill count) for tags on at least one public skill.

    Most used first, then alphabetical, so the order is stable.
    """

    skill_count = func.count(Skill.id).label("skill_count")
    query = (
        select(Tag.name, skill_count)
        .join(skill_tags, skill_tags.c.tag_id == Tag.id)
        .join(Skill, Skill.id == skill_tags.c.skill_id)
        .where(Skill.is_public.is_(True))
        .group_by(Tag.id, Tag.name)
        .order_by(skill_count.desc(), Tag.name.asc())
        .limit(limit)
    )
    return [(name, count) for name, count in db.execute(query)]
