from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class WorkspaceCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=2000)
    skill_ids: list[int] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def unique_skills(self):
        if len(self.skill_ids) != len(set(self.skill_ids)):
            raise ValueError("A skill can only be pinned once in a workspace.")
        if any(skill_id < 1 for skill_id in self.skill_ids):
            raise ValueError("Skill IDs must be positive.")
        return self


class WorkspaceUpdate(WorkspaceCreate):
    pass


class WorkspaceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    owner_id: int
    title: str
    description: str
    skill_ids: list[int]
    created_at: datetime
    updated_at: datetime
