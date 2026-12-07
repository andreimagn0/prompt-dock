from fastapi import APIRouter, Depends, status

from app.core.dependencies import (
    DbSession,
    get_current_user,
    get_current_user_without_renewing,
)
from app.models.user import User
from app.schemas.notification import (
    NotificationResponse,
    NotificationUnreadCount,
)
from app.services.notification import NotificationService


router = APIRouter(
    prefix="/notifications",
    tags=["Notifications"],
)


@router.get("", response_model=list[NotificationResponse])
def list_notifications(
    db: DbSession,
    current_user: User = Depends(get_current_user_without_renewing),
):
    return NotificationService(db).list_notifications(current_user.id)


@router.get("/unread-count", response_model=NotificationUnreadCount)
def unread_count(
    db: DbSession,
    current_user: User = Depends(get_current_user_without_renewing),
):
    return {
        "unread_count": NotificationService(db).unread_count(current_user.id)
    }


@router.put("/{notification_id}/read", response_model=NotificationResponse)
def mark_notification_read(
    notification_id: int,
    db: DbSession,
    current_user: User = Depends(get_current_user),
):
    return NotificationService(db).mark_read(
        notification_id,
        current_user.id,
    )


@router.put("/read-all", status_code=status.HTTP_204_NO_CONTENT)
def mark_all_notifications_read(
    db: DbSession,
    current_user: User = Depends(get_current_user),
):
    NotificationService(db).mark_all_read(current_user.id)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def clear_notifications(
    db: DbSession,
    current_user: User = Depends(get_current_user),
):
    NotificationService(db).clear_all(current_user.id)


@router.delete(
    "/{notification_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_notification(
    notification_id: int,
    db: DbSession,
    current_user: User = Depends(get_current_user),
):
    NotificationService(db).delete_notification(
        notification_id,
        current_user.id,
    )