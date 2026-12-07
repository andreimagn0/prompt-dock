from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.core.dependencies import DbSession, get_current_user
from app.models.user import User
from app.schemas.workspace import WorkspaceCreate, WorkspaceResponse, WorkspaceUpdate
from app.services.workspace import WorkspaceService

router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


@router.get("", response_model=list[WorkspaceResponse])
def list_workspaces(db: DbSession, user: Annotated[User, Depends(get_current_user)]):
    return WorkspaceService(db).list(user.id)


@router.post("", response_model=WorkspaceResponse, status_code=status.HTTP_201_CREATED)
def create_workspace(data: WorkspaceCreate, db: DbSession, user: Annotated[User, Depends(get_current_user)]):
    return WorkspaceService(db).create(data, user.id)


@router.get("/{workspace_id}", response_model=WorkspaceResponse)
def get_workspace(workspace_id: int, db: DbSession, user: Annotated[User, Depends(get_current_user)]):
    return WorkspaceService(db).get(workspace_id, user.id)


@router.put("/{workspace_id}", response_model=WorkspaceResponse)
def update_workspace(workspace_id: int, data: WorkspaceUpdate, db: DbSession, user: Annotated[User, Depends(get_current_user)]):
    return WorkspaceService(db).update(workspace_id, data, user.id)


@router.delete("/{workspace_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workspace(workspace_id: int, db: DbSession, user: Annotated[User, Depends(get_current_user)]):
    WorkspaceService(db).remove(workspace_id, user.id)
