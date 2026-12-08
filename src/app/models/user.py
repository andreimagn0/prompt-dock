
"""User database model."""

from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, index=True
    )
    username: Mapped[str] = mapped_column(
        String(30), unique=True, nullable=False, index=True
    )
    email: Mapped[str] = mapped_column(
        String(255), unique=True, nullable=False, index=True
    )
    password_hash: Mapped[str] = mapped_column(String, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    # Skills created by this user
    skills = relationship(
        "Skill",
        back_populates="user",
        cascade="all, delete-orphan",
    )

    # Community feature relationships
    comments = relationship(
        "Comment", back_populates="user", cascade="all, delete-orphan"
    )
    ratings = relationship(
        "Rating", back_populates="user", cascade="all, delete-orphan"
    )
    saved_skills = relationship(
        "SavedSkill", back_populates="user", cascade="all, delete-orphan"
    )
    collections = relationship(
        "Collection", back_populates="user", cascade="all, delete-orphan"
    )
    versions = relationship(
        "SkillVersion", back_populates="creator", cascade="all, delete-orphan"
    )
    forks = relationship(
        "Fork", back_populates="user", cascade="all, delete-orphan"
    )
    avatar = relationship(
        "UserAvatar", uselist=False, cascade="all, delete-orphan"
    )
    notifications = relationship(
        "Notification",
        foreign_keys="Notification.recipient_id",
        back_populates="recipient",
        cascade="all, delete-orphan",
    )

    @property
    def avatar_updated_at(self) -> datetime | None:
        """When the profile picture last changed, or None without one."""
        return self.avatar.updated_at if self.avatar else None
