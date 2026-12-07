"""Business logic for in-app notifications."""

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.repository.notification import NotificationRepository


class NotificationService:
    def __init__(self, db: Session):
        self.repo = NotificationRepository(db)

    def create_event(
        self,
        *,
        event_type: str,
        actor_id: int,
        recipient_id: int,
        target_skill_id: int | None,
        event_key: str,
    ):
        if actor_id == recipient_id:
            return None

        return self.repo.create(
            event_type=event_type,
            actor_id=actor_id,
            recipient_id=recipient_id,
            target_skill_id=target_skill_id,
            event_key=event_key,
        )

    def list_notifications(self, user_id: int):
        return self.repo.list_for_user(user_id)

    def unread_count(self, user_id: int) -> int:
        return self.repo.unread_count(user_id)

    def mark_read(self, notification_id: int, user_id: int):
        notification = self.repo.get_for_user(notification_id, user_id)

        if not notification:
            raise HTTPException(
                status_code=404,
                detail="Notification not found.",
            )

        return self.repo.mark_read(notification)

    def mark_all_read(self, user_id: int):
        self.repo.mark_all_read(user_id)

    def delete_notification(self, notification_id: int, user_id: int):
        notification = self.repo.get_for_user(notification_id, user_id)

        if not notification:
            raise HTTPException(
                status_code=404,
                detail="Notification not found.",
            )

        self.repo.delete(notification)

    def clear_all(self, user_id: int):
        self.repo.delete_all(user_id)
