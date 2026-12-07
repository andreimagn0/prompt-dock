from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.user import UserPublic


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_type: str
    is_read: bool
    created_at: datetime
    read_at: datetime | None

    actor: UserPublic
    target_skill_id: int | None


class NotificationUnreadCount(BaseModel):
    unread_count: int