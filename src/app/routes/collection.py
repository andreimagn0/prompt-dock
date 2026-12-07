"""API routes for a user's private collections of skills."""

from fastapi import APIRouter, Depends, status

from app.core.dependencies import DbSession, get_current_user
from app.models.user import User
from app.schemas.collection import (
    CollectionCreate,
    CollectionDetail,
    CollectionSummary,
)
from app.services.collection import CollectionService

router = APIRouter(prefix="/collections", tags=["Collections"])


@router.get("", response_model=list[CollectionSummary])
def list_collections(db: DbSession, current_user: User = Depends(get_current_user)):
    return CollectionService(db).list_collections(current_user.id)


@router.post("", response_model=CollectionSummary, status_code=status.HTTP_201_CREATED)
def create_collection(
    data: CollectionCreate,
    db: DbSession,
    current_user: User = Depends(get_current_user),
):
    return CollectionService(db).create_collection(current_user.id, data.name)


@router.get("/{collection_id}", response_model=CollectionDetail)
def get_collection(
    collection_id: int,
    db: DbSession,
    current_user: User = Depends(get_current_user),
):
    return CollectionService(db).get_collection(collection_id, current_user.id)


@router.patch("/{collection_id}", response_model=CollectionSummary)
def rename_collection(
    collection_id: int,
    data: CollectionCreate,
    db: DbSession,
    current_user: User = Depends(get_current_user),
):
    return CollectionService(db).rename_collection(
        collection_id, current_user.id, data.name
    )


@router.delete("/{collection_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_collection(
    collection_id: int,
    db: DbSession,
    current_user: User = Depends(get_current_user),
):
    CollectionService(db).delete_collection(collection_id, current_user.id)


@router.post(
    "/{collection_id}/skills/{skill_id}",
    response_model=CollectionSummary,
    status_code=status.HTTP_201_CREATED,
)
def add_skill(
    collection_id: int,
    skill_id: int,
    db: DbSession,
    current_user: User = Depends(get_current_user),
):
    return CollectionService(db).add_skill(collection_id, skill_id, current_user.id)


@router.delete(
    "/{collection_id}/skills/{skill_id}", status_code=status.HTTP_204_NO_CONTENT
)
def remove_skill(
    collection_id: int,
    skill_id: int,
    db: DbSession,
    current_user: User = Depends(get_current_user),
):
    CollectionService(db).remove_skill(collection_id, skill_id, current_user.id)
