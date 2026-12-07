"""Database queries for collections."""

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.collection import Collection, CollectionItem
from app.models.skill import Skill


class CollectionRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_collections(self, user_id: int) -> list[Collection]:
        statement = (
            select(Collection)
            .where(Collection.user_id == user_id)
            .order_by(Collection.created_at.desc(), Collection.id.desc())
        )
        return list(self.db.scalars(statement).all())

    def get_collection(self, collection_id: int) -> Collection | None:
        return self.db.get(Collection, collection_id)

    def name_taken(self, user_id: int, name: str, ignore_id: int | None = None) -> bool:
        statement = select(Collection.id).where(
            Collection.user_id == user_id,
            func.lower(Collection.name) == name.lower(),
        )
        if ignore_id is not None:
            statement = statement.where(Collection.id != ignore_id)
        return self.db.scalar(statement) is not None

    def get_item(self, collection_id: int, skill_id: int) -> CollectionItem | None:
        statement = select(CollectionItem).where(
            CollectionItem.collection_id == collection_id,
            CollectionItem.skill_id == skill_id,
        )
        return self.db.scalar(statement)

    def visible_skills(self, collection_id: int, user_id: int) -> list[Skill]:
        """Skills in the collection that the user can still see, newest added first."""
        statement = (
            select(Skill)
            .join(CollectionItem, CollectionItem.skill_id == Skill.id)
            .where(
                CollectionItem.collection_id == collection_id,
                or_(Skill.is_public.is_(True), Skill.user_id == user_id),
            )
            .options(selectinload(Skill.user), selectinload(Skill.ratings))
            .order_by(CollectionItem.added_at.desc(), CollectionItem.id.desc())
        )
        return list(self.db.scalars(statement).all())

    def get_skill(self, skill_id: int) -> Skill | None:
        return self.db.get(Skill, skill_id)

    def add(self, record):
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def save(self, record):
        self.db.commit()
        self.db.refresh(record)
        return record

    def delete(self, record) -> None:
        self.db.delete(record)
        self.db.commit()
