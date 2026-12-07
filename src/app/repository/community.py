
"""Database operations for community features."""

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.models.comment import Comment
from app.models.fork import Fork
from app.models.rating import Rating
from app.models.saved_skill import SavedSkill
from app.models.skill import Skill
from app.models.skill_version import SkillVersion


class CommunityRepository:
    """Database queries for versions, forks, comments, ratings, and saved skills."""

    def __init__(self, db: Session):
        self.db = db

    def get_skill(self, skill_id: int):
        return self.db.get(Skill, skill_id)

    def get_comment(self, comment_id: int):
        return self.db.get(Comment, comment_id)

    def get_rating(self, skill_id: int, user_id: int):
        statement = select(Rating).where(
            Rating.skill_id == skill_id,
            Rating.user_id == user_id,
        )
        return self.db.scalar(statement)

    def get_fork_by_forked_skill(self, forked_skill_id: int):
        statement = select(Fork).where(Fork.forked_skill_id == forked_skill_id)
        return self.db.scalar(statement)

    def get_saved_skill(self, skill_id: int, user_id: int):
        statement = select(SavedSkill).where(
            SavedSkill.skill_id == skill_id,
            SavedSkill.user_id == user_id,
        )
        return self.db.scalar(statement)

    def list_comments(self, skill_id: int):
        statement = (
            select(Comment)
            .where(Comment.skill_id == skill_id)
            .order_by(Comment.created_at.desc())
        )
        return list(self.db.scalars(statement).all())

    def list_versions(self, skill_id: int):
        statement = (
            select(SkillVersion)
            .where(SkillVersion.skill_id == skill_id)
            .order_by(SkillVersion.version_number.desc())
        )
        return list(self.db.scalars(statement).all())

    def list_forks(self, original_skill_id: int):
        """Return skills forked from the given original skill."""

        statement = (
            select(Skill)
            .options(selectinload(Skill.user), selectinload(Skill.ratings))
            .where(Skill.parent_skill_id == original_skill_id)
            .order_by(Skill.created_at.desc())
        )
        return list(self.db.scalars(statement).all())

    def list_saved_skills(self, user_id: int):
        statement = (
            select(SavedSkill)
            .join(SavedSkill.skill)
            .where(
                SavedSkill.user_id == user_id,
                or_(Skill.is_public.is_(True), Skill.user_id == user_id),
            )
            .order_by(SavedSkill.created_at.desc())
        )
        return list(self.db.scalars(statement).all())

    def upsert_rating(self, skill_id: int, user_id: int, value: int) -> Rating:
        """Create the user's rating for a skill, or change it if one exists.

        The unique constraint on (skill_id, user_id) keeps one rating per user.
        If two requests race and the insert loses, update the row that won.
        """

        rating = self.get_rating(skill_id, user_id)
        if rating is not None:
            rating.value = value
            self.db.commit()
        else:
            rating = Rating(skill_id=skill_id, user_id=user_id, value=value)
            self.db.add(rating)
            try:
                self.db.commit()
            except IntegrityError:
                self.db.rollback()
                rating = self.get_rating(skill_id, user_id)
                if rating is None:
                    raise
                rating.value = value
                self.db.commit()

        self.db.refresh(rating)
        return rating

    def create_fork_copy(self, original: Skill, user_id: int, title: str) -> Fork:
        """Copy a skill for user_id and record the fork in one transaction.

        Only the skill's own fields and its tags are copied. Ratings,
        comments, saves, versions, and ownership stay with the original.
        """

        copy = Skill(
            title=title,
            description=original.description,
            content=original.content,
            category_id=original.category_id,
            is_public=original.is_public,
            user_id=user_id,
            parent_skill_id=original.id,
            tags=list(original.tags),
        )
        try:
            self.db.add(copy)
            self.db.flush()  # assigns copy.id without committing
            fork = Fork(
                original_skill_id=original.id,
                forked_skill_id=copy.id,
                user_id=user_id,
            )
            self.db.add(fork)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

        self.db.refresh(fork)
        return fork

    def link_fork(self, original: Skill, forked: Skill, user_id: int) -> Fork:
        """Record an existing skill as a fork of original in one transaction."""

        try:
            forked.parent_skill_id = original.id
            fork = Fork(
                original_skill_id=original.id,
                forked_skill_id=forked.id,
                user_id=user_id,
            )
            self.db.add(fork)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

        self.db.refresh(fork)
        return fork

    def add(self, record):
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def delete(self, record):
        self.db.delete(record)
        self.db.commit()
