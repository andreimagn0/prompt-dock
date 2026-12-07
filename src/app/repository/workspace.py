from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.workspace import Workspace


def list_workspaces(db: Session, owner_id: int) -> list[Workspace]:
    statement = select(Workspace).where(Workspace.owner_id == owner_id).order_by(Workspace.updated_at.desc(), Workspace.id)
    return list(db.scalars(statement))


def get_workspace(db: Session, workspace_id: int) -> Workspace | None:
    return db.get(Workspace, workspace_id)


def save(db: Session, workspace: Workspace) -> Workspace:
    db.add(workspace)
    db.commit()
    db.refresh(workspace)
    return workspace


def delete(db: Session, workspace: Workspace) -> None:
    db.delete(workspace)
    db.commit()
