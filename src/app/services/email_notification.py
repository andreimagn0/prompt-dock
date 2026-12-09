"""SMTP email delivery for community notifications."""

import logging
import smtplib
from email.message import EmailMessage
from threading import Thread

from app.core.settings import settings

logger = logging.getLogger(__name__)

EVENT_TEXT = {
    "comment": "commented on",
    "rating": "rated",
    "fork": "forked",
    "like": "liked",
}


def build_notification_email(
    *,
    to_email: str,
    recipient_username: str,
    actor_username: str,
    event_type: str,
    target_skill_id: int | None,
) -> EmailMessage:

    action = EVENT_TEXT.get(event_type, "interacted with")

    base_url = settings.site_url.rstrip("/")

    target_url = (
        f"{base_url}/skills/{target_skill_id}"
        if target_skill_id is not None
        else base_url
    )

    message = EmailMessage()

    message["From"] = settings.email_from
    message["To"] = to_email
    message["Subject"] = (
        f"Prompt-Dock: @{actor_username} {action} your skill"
    )

    message.set_content(
        f"Hi @{recipient_username},\n\n"
        f"@{actor_username} {action} your skill on Prompt-Dock.\n\n"
        f"View it here: {target_url}\n\n"
        "You can disable email notifications from your Prompt-Dock settings."
    )

    return message


def _deliver(message: EmailMessage) -> None:
    try:
        with smtplib.SMTP(
            settings.smtp_host,
            settings.smtp_port,
            timeout=5,
        ) as smtp:

            if settings.smtp_starttls:
                smtp.starttls()

            if settings.smtp_username:
                smtp.login(
                    settings.smtp_username,
                    settings.smtp_password or "",
                )

            smtp.send_message(message)

    except Exception as exc:
        # Email failure must not break the original user action.
        logger.warning(
            "Email notification delivery failed: %s",
            type(exc).__name__,
        )


def queue_notification_email(**kwargs) -> None:

    if not settings.email_notifications_enabled:
        return

    message = build_notification_email(**kwargs)

    Thread(
        target=_deliver,
        args=(message,),
        daemon=True,
    ).start()