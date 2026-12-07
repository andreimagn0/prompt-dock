from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class WorkflowStepInput(BaseModel):
    skill_id: int = Field(ge=1)
    name: str = Field(min_length=1, max_length=80)


class WorkflowCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=2000)
    steps: list[WorkflowStepInput] = Field(default_factory=list, max_length=50)

    @model_validator(mode="after")
    def unique_skills(self):
        ids = [step.skill_id for step in self.steps]
        if len(ids) != len(set(ids)):
            raise ValueError("A skill can appear only once in a workflow.")
        return self


class WorkflowUpdate(WorkflowCreate):
    pass


class WorkflowResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    owner_id: int
    title: str
    description: str
    steps: list[dict[str, object]]
    created_at: datetime
    updated_at: datetime
