from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.skill import Skill
from app.models.workspace import Workspace
from app.repository import workspace as repository
from app.schemas.workspace import WorkspaceCreate, WorkspaceUpdate


class WorkspaceService:
    def __init__(self, db: Session):
        self.db = db

    def list(self, owner_id: int):
        return repository.list_workspaces(self.db, owner_id)

    def get(self, workspace_id: int, owner_id: int):
        workspace = repository.get_workspace(self.db, workspace_id)
        if workspace is None or workspace.owner_id != owner_id:
            raise HTTPException(status_code=404, detail="Workspace not found.")
        return workspace

    def _validate_skills(self, skill_ids: list[int], owner_id: int):
        for skill_id in skill_ids:
            skill = self.db.get(Skill, skill_id)
            if skill is None or (not skill.is_public and skill.user_id != owner_id):
                raise HTTPException(status_code=404, detail="A workspace skill was not found.")

    def create(self, data: WorkspaceCreate, owner_id: int):
        self._validate_skills(data.skill_ids, owner_id)
        item = Workspace(owner_id=owner_id, title=data.title, description=data.description, skill_ids=data.skill_ids)
        return repository.save(self.db, item)

    def update(self, workspace_id: int, data: WorkspaceUpdate, owner_id: int):
        item = self.get(workspace_id, owner_id)
        self._validate_skills(data.skill_ids, owner_id)
        item.title = data.title
        item.description = data.description
        item.skill_ids = data.skill_ids
        return repository.save(self.db, item)

    def remove(self, workspace_id: int, owner_id: int):
        repository.delete(self.db, self.get(workspace_id, owner_id))
