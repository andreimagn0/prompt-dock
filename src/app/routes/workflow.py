from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.core.dependencies import DbSession, get_current_user
from app.models.user import User
from app.schemas.workflow import WorkflowCreate, WorkflowResponse, WorkflowUpdate
from app.services.workflow import WorkflowService

router = APIRouter(prefix="/workflows", tags=["Workflows"])


@router.get("", response_model=list[WorkflowResponse])
def list_workflows(db: DbSession, user: Annotated[User, Depends(get_current_user)]):
    return WorkflowService(db).list(user.id)


@router.post("", response_model=WorkflowResponse, status_code=status.HTTP_201_CREATED)
def create_workflow(data: WorkflowCreate, db: DbSession, user: Annotated[User, Depends(get_current_user)]):
    return WorkflowService(db).create(data, user.id)


@router.get("/{workflow_id}", response_model=WorkflowResponse)
def get_workflow(workflow_id: int, db: DbSession, user: Annotated[User, Depends(get_current_user)]):
    return WorkflowService(db).get(workflow_id, user.id)


@router.put("/{workflow_id}", response_model=WorkflowResponse)
def update_workflow(workflow_id: int, data: WorkflowUpdate, db: DbSession, user: Annotated[User, Depends(get_current_user)]):
    return WorkflowService(db).update(workflow_id, data, user.id)


@router.delete("/{workflow_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workflow(workflow_id: int, db: DbSession, user: Annotated[User, Depends(get_current_user)]):
    WorkflowService(db).remove(workflow_id, user.id)
