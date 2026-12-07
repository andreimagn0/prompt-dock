from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.workflow import Workflow


def list_workflows(db: Session, owner_id: int) -> list[Workflow]:
    return list(db.scalars(select(Workflow).where(Workflow.owner_id == owner_id).order_by(Workflow.updated_at.desc(), Workflow.id)))


def get_workflow(db: Session, workflow_id: int) -> Workflow | None:
    return db.get(Workflow, workflow_id)


def save(db: Session, workflow: Workflow) -> Workflow:
    db.add(workflow)
    db.commit()
    db.refresh(workflow)
    return workflow


def delete(db: Session, workflow: Workflow) -> None:
    db.delete(workflow)
    db.commit()
