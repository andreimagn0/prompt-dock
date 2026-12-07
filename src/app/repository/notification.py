"""Database operations for in-app notifications."""

from datetime import datetime, timezone

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app.models.notification import Notification


class NotificationRepository:
    def __init__(self, db: Session):
        self.db = db

    def create(
        self,
        *,
        event_type: str,
        actor_id: int,
        recipient_id: int,
        target_skill_id: int | None,
        event_key: str,
    ) -> Notification | None:
        existing = self.db.scalar(
            select(Notification).where(
                Notification.event_type == event_type,
                Notification.actor_id == actor_id,
                Notification.recipient_id == recipient_id,
                Notification.target_skill_id == target_skill_id,
                Notification.event_key == event_key,
            )
        )

        if existing:
            return None

        notification = Notification(
            event_type=event_type,
            actor_id=actor_id,
            recipient_id=recipient_id,
            target_skill_id=target_skill_id,
            event_key=event_key,
        )

        self.db.add(notification)
        self.db.commit()
        self.db.refresh(notification)

        return notification

    def list_for_user(self, user_id: int) -> list[Notification]:
        statement = (
            select(Notification)
            .options(
                selectinload(Notification.actor),
                selectinload(Notification.target_skill),
            )
            .where(Notification.recipient_id == user_id)
            .order_by(Notification.created_at.desc())
        )

        return list(self.db.scalars(statement).all())

    def get_for_user(
        self,
        notification_id: int,
        user_id: int,
    ) -> Notification | None:
        return self.db.scalar(
            select(Notification).where(
                Notification.id == notification_id,
                Notification.recipient_id == user_id,
            )
        )

    def unread_count(self, user_id: int) -> int:
        statement = select(func.count()).select_from(Notification).where(
            Notification.recipient_id == user_id,
            Notification.is_read.is_(False),
        )

        return int(self.db.scalar(statement) or 0)

    def mark_read(self, notification: Notification) -> Notification:
        if not notification.is_read:
            notification.is_read = True
            notification.read_at = datetime.now(timezone.utc)
            self.db.commit()
            self.db.refresh(notification)

        return notification

    def mark_all_read(self, user_id: int) -> None:
        notifications = self.db.scalars(
            select(Notification).where(
                Notification.recipient_id == user_id,
                Notification.is_read.is_(False),
            )
        ).all()

        now = datetime.now(timezone.utc)

        for notification in notifications:
            notification.is_read = True
            notification.read_at = now

        self.db.commit()

    def delete(self, notification: Notification) -> None:
        self.db.delete(notification)
        self.db.commit()

    def delete_all(self, user_id: int) -> None:
        self.db.execute(
            delete(Notification).where(Notification.recipient_id == user_id)
        )
        self.db.commit()
