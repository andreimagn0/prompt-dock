"""Business logic for in-app and email notifications."""

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.notification_preference import NotificationPreference
from app.models.user import User
from app.repository.notification import NotificationRepository
from app.services.email_notification import queue_notification_email


class NotificationService:
    def __init__(self, db: Session):
        self.db = db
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
        # Don't notify users about their own actions.
        if actor_id == recipient_id:
            return None

        # Create the normal in-app notification first.
        # The repository already prevents duplicate events.
        notification = self.repo.create(
            event_type=event_type,
            actor_id=actor_id,
            recipient_id=recipient_id,
            target_skill_id=target_skill_id,
            event_key=event_key,
        )

        # If this event already existed, don't send another email either.
        if notification is None:
            return None

        # Users receive email notifications by default unless they turn them off.
        preference = self.db.get(
            NotificationPreference,
            recipient_id,
        )

        if preference is None or preference.email_enabled:
            actor = self.db.get(User, actor_id)
            recipient = self.db.get(User, recipient_id)

            if actor is not None and recipient is not None:
                queue_notification_email(
                    to_email=recipient.email,
                    recipient_username=recipient.username,
                    actor_username=actor.username,
                    event_type=event_type,
                    target_skill_id=target_skill_id,
                )

        return notification

    def list_notifications(self, user_id: int):
        return self.repo.list_for_user(user_id)

    def unread_count(self, user_id: int) -> int:
        return self.repo.unread_count(user_id)

    def mark_read(self, notification_id: int, user_id: int):
        notification = self.repo.get_for_user(
            notification_id,
            user_id,
        )

        if not notification:
            raise HTTPException(
                status_code=404,
                detail="Notification not found.",
            )

        return self.repo.mark_read(notification)

    def mark_all_read(self, user_id: int):
        self.repo.mark_all_read(user_id)

    def delete_notification(
        self,
        notification_id: int,
        user_id: int,
    ):
        notification = self.repo.get_for_user(
            notification_id,
            user_id,
        )

        if not notification:
            raise HTTPException(
                status_code=404,
                detail="Notification not found.",
            )

        self.repo.delete(notification)

    def clear_all(self, user_id: int):
        self.repo.delete_all(user_id)