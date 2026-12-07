"""Tag model: a short normalized label shared by many skills."""

from typing import TYPE_CHECKING

from sqlalchemy import Column, ForeignKey, Integer, String, Table
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.skill import Skill

# Must match the longest name app.schemas.tag accepts
TAG_NAME_MAX_LENGTH = 30

# Links skills and tags. Deleting a skill or a tag removes its links.
skill_tags = Table(
    "skill_tags",
    Base.metadata,
    Column(
        "skill_id",
        ForeignKey("skills.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "tag_id",
        ForeignKey("tags.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    ),
)


class Tag(Base):
    __tablename__ = "tags"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    # stored normalized (lowercase, hyphens), so the unique constraint
    # also stops "Python" and "python" from becoming two tags
    name: Mapped[str] = mapped_column(
        String(TAG_NAME_MAX_LENGTH), unique=True, nullable=False
    )

    skills: Mapped[list["Skill"]] = relationship(
        secondary=skill_tags, back_populates="tags"
    )
