"""Business rules for collections.

Collections are private: someone else's collection is reported as missing,
so its existence is never revealed.
"""

from fastapi import HTTPException

from app.models.collection import Collection, CollectionItem
from app.repository.collection import CollectionRepository
from app.schemas.collection import CollectionDetail, CollectionSummary

NAME_TAKEN = "You already have a collection with that name."


class CollectionService:
    def __init__(self, db):
        self.repo = CollectionRepository(db)

    def list_collections(self, user_id: int) -> list[CollectionSummary]:
        return [
            self._summary(collection, user_id)
            for collection in self.repo.list_collections(user_id)
        ]

    def create_collection(self, user_id: int, name: str) -> CollectionSummary:
        if self.repo.name_taken(user_id, name):
            raise HTTPException(status_code=409, detail=NAME_TAKEN)
        collection = self.repo.add(Collection(user_id=user_id, name=name))
        return self._summary(collection, user_id)

    def rename_collection(
        self, collection_id: int, user_id: int, name: str
    ) -> CollectionSummary:
        collection = self._require_own(collection_id, user_id)
        if self.repo.name_taken(user_id, name, ignore_id=collection.id):
            raise HTTPException(status_code=409, detail=NAME_TAKEN)
        collection.name = name
        return self._summary(self.repo.save(collection), user_id)

    def delete_collection(self, collection_id: int, user_id: int) -> None:
        self.repo.delete(self._require_own(collection_id, user_id))

    def get_collection(self, collection_id: int, user_id: int) -> CollectionDetail:
        collection = self._require_own(collection_id, user_id)
        return CollectionDetail(
            id=collection.id,
            name=collection.name,
            created_at=collection.created_at,
            skills=self.repo.visible_skills(collection.id, user_id),
        )

    def add_skill(
        self, collection_id: int, skill_id: int, user_id: int
    ) -> CollectionSummary:
        collection = self._require_own(collection_id, user_id)

        skill = self.repo.get_skill(skill_id)
        if not skill or (not skill.is_public and skill.user_id != user_id):
            raise HTTPException(status_code=404, detail="Skill not found.")

        if self.repo.get_item(collection.id, skill_id):
            raise HTTPException(
                status_code=409, detail="Skill is already in this collection."
            )

        self.repo.add(CollectionItem(collection_id=collection.id, skill_id=skill_id))
        return self._summary(collection, user_id)

    def remove_skill(self, collection_id: int, skill_id: int, user_id: int) -> None:
        collection = self._require_own(collection_id, user_id)
        item = self.repo.get_item(collection.id, skill_id)
        if not item:
            raise HTTPException(
                status_code=404, detail="Skill is not in this collection."
            )
        self.repo.delete(item)

    def _summary(self, collection: Collection, user_id: int) -> CollectionSummary:
        return CollectionSummary(
            id=collection.id,
            name=collection.name,
            created_at=collection.created_at,
            skill_ids=[s.id for s in self.repo.visible_skills(collection.id, user_id)],
        )

    def _require_own(self, collection_id: int, user_id: int) -> Collection:
        collection = self.repo.get_collection(collection_id)
        if not collection or collection.user_id != user_id:
            raise HTTPException(status_code=404, detail="Collection not found.")
        return collection
