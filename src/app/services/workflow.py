from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.skill import Skill
from app.models.workflow import Workflow
from app.repository import workflow as repository
from app.schemas.workflow import WorkflowCreate, WorkflowUpdate


class WorkflowService:
    def __init__(self, db: Session):
        self.db = db

    def list(self, owner_id: int):
        return repository.list_workflows(self.db, owner_id)

    def get(self, workflow_id: int, owner_id: int):
        workflow = repository.get_workflow(self.db, workflow_id)
        if workflow is None or workflow.owner_id != owner_id:
            raise HTTPException(status_code=404, detail="Workflow not found.")
        return workflow

    def _steps(self, data, owner_id: int):
        steps = []
        for step in data.steps:
            skill = self.db.get(Skill, step.skill_id)
            if skill is None:
                raise HTTPException(status_code=404, detail="A workflow skill was not found.")
            if not skill.is_public and skill.user_id != owner_id:
                raise HTTPException(status_code=404, detail="A workflow skill was not found.")
            steps.append((step, skill))
        return steps

    def create(self, data: WorkflowCreate, owner_id: int):
        steps = self._steps(data, owner_id)
        workflow = Workflow(
            owner_id=owner_id,
            title=data.title,
            description=data.description,
            steps=[{"skill_id": step.skill_id, "name": step.name} for step, _ in steps],
        )
        return repository.save(self.db, workflow)

    def update(self, workflow_id: int, data: WorkflowUpdate, owner_id: int):
        workflow = self.get(workflow_id, owner_id)
        steps = self._steps(data, owner_id)
        workflow.title = data.title
        workflow.description = data.description
        workflow.steps = [{"skill_id": step.skill_id, "name": step.name} for step, _ in steps]
        return repository.save(self.db, workflow)

    def remove(self, workflow_id: int, owner_id: int):
        workflow = self.get(workflow_id, owner_id)
        repository.delete(self.db, workflow)
