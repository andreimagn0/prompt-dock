"""Business logic for community features."""

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.comment import Comment
from app.models.saved_skill import SavedSkill
from app.models.skill import Skill
from app.models.skill_version import SkillVersion
from app.repository.community import CommunityRepository
from app.schemas.community import (
    CommentCreate,
    CommentUpdate,
    RatingCreate,
    SkillVersionCreate,
)
from app.services.notification import NotificationService

# matches the copy title the frontend used before the server made the copy;
# 93 + len(" (Fork)") fits the 100-character title column
FORK_TITLE_SUFFIX = " (Fork)"
FORK_TITLE_PREFIX_LENGTH = 100 - len(FORK_TITLE_SUFFIX)


def fork_title(title: str) -> str:
    return f"{title[:FORK_TITLE_PREFIX_LENGTH]}{FORK_TITLE_SUFFIX}"


class CommunityService:
    def __init__(self, db: Session):
        self.db = db
        self.repo = CommunityRepository(db)
        self.notifications = NotificationService(db)

    def list_comments(self, skill_id: int):
        self._require_skill(skill_id)
        return self.repo.list_comments(skill_id)

    def create_comment(
        self, skill_id: int, user_id: int, data: CommentCreate
    ):
        skill = self._require_skill(skill_id)

        comment = Comment(
            skill_id=skill_id,
            user_id=user_id,
            content=data.content,
        )
        comment = self.repo.add(comment)

        self.notifications.create_event(
            event_type="comment",
            actor_id=user_id,
            recipient_id=skill.user_id,
            target_skill_id=skill.id,
            event_key=f"comment:{comment.id}",
        )

        return comment

    def update_comment(
        self, comment_id: int, user_id: int, data: CommentUpdate
    ):
        comment = self._require_comment(comment_id)
        self._require_owner(comment.user_id, user_id)
        comment.content = data.content
        self.db.commit()
        self.db.refresh(comment)
        return comment

    def delete_comment(self, comment_id: int, user_id: int):
        comment = self._require_comment(comment_id)
        self._require_owner(comment.user_id, user_id)
        self.repo.delete(comment)

    def create_or_update_rating(
        self, skill_id: int, user_id: int, data: RatingCreate
    ):
        """PUT semantics: one rating per user per skill, replaced on repeat."""

        skill = self._require_visible_skill(skill_id, user_id)

        if skill.user_id == user_id:
            raise HTTPException(
                status_code=403,
                detail="You can't rate your own skill.",
            )

        rating = self.repo.upsert_rating(skill_id, user_id, data.value)

        self.notifications.create_event(
            event_type="rating",
            actor_id=user_id,
            recipient_id=skill.user_id,
            target_skill_id=skill.id,
            event_key=f"rating:{rating.id}",
        )

        return rating

    def get_my_rating(self, skill_id: int, user_id: int):
        """The user's own rating for a skill, or None if they haven't rated it."""

        self._require_visible_skill(skill_id, user_id)
        return self.repo.get_rating(skill_id, user_id)

    def save_skill(self, skill_id: int, user_id: int):
        skill = self._require_skill(skill_id)

        if not skill.is_public and skill.user_id != user_id:
            raise HTTPException(
                status_code=404,
                detail="Skill not found.",
            )

        if self.repo.get_saved_skill(skill_id, user_id):
            raise HTTPException(
                status_code=409,
                detail="Skill is already saved.",
            )

        return self.repo.add(
            SavedSkill(skill_id=skill_id, user_id=user_id)
        )

    def unsave_skill(self, skill_id: int, user_id: int):
        saved = self.repo.get_saved_skill(skill_id, user_id)

        if not saved:
            raise HTTPException(
                status_code=404,
                detail="Saved skill not found.",
            )

        self.repo.delete(saved)

    def list_saved_skills(self, user_id: int):
        return self.repo.list_saved_skills(user_id)

    def list_versions(self, skill_id: int, user_id: int | None = None):
        self._require_visible_skill(skill_id, user_id)
        return self.repo.list_versions(skill_id)

    def create_version(
        self, skill_id: int, user_id: int, data: SkillVersionCreate
    ):
        skill = self._require_skill(skill_id)
        self._require_owner(skill.user_id, user_id)

        version = SkillVersion(
            skill_id=skill_id,
            version_number=data.version_number,
            title=data.title,
            description=data.description,
            content=data.content,
            created_by=user_id,
        )

        try:
            return self.repo.add(version)
        except Exception:
            self.db.rollback()
            raise HTTPException(
                status_code=409,
                detail="Could not create version. Check whether that version number already exists.",
            )

    def list_forks(
        self,
        original_skill_id: int,
        user_id: int | None = None,
    ):
        """List forks that the requesting user is allowed to see."""

        self._require_visible_skill(original_skill_id, user_id)

        forks = self.repo.list_forks(original_skill_id)

        # Public forks are visible to everyone.
        # Private forks are visible only to their owner.
        return [
            fork
            for fork in forks
            if fork.is_public
            or (user_id is not None and fork.user_id == user_id)
        ]

    def create_fork(
        self,
        original_skill_id: int,
        user_id: int,
        forked_skill_id: int | None = None,
    ):
        original = self._require_visible_skill(original_skill_id, user_id)

        if forked_skill_id is None:
            try:
                fork = self.repo.create_fork_copy(
                    original,
                    user_id,
                    fork_title(original.title),
                )

                self.notifications.create_event(
                    event_type="fork",
                    actor_id=user_id,
                    recipient_id=original.user_id,
                    target_skill_id=original.id,
                    event_key=f"fork:{fork.id}",
                )

                return fork

            except IntegrityError:
                raise HTTPException(
                    status_code=409,
                    detail="Could not create fork.",
                )

        forked = self._require_visible_skill(forked_skill_id, user_id)
        self._require_owner(forked.user_id, user_id)

        if (
            forked.parent_skill_id is not None
            or self.repo.get_fork_by_forked_skill(forked.id) is not None
        ):
            raise HTTPException(
                status_code=409,
                detail="This skill is already a fork.",
            )

        if self._is_ancestor(forked, original):
            raise HTTPException(
                status_code=400,
                detail="A skill cannot be a fork of one of its own forks.",
            )

        try:
            fork = self.repo.link_fork(original, forked, user_id)

            self.notifications.create_event(
                event_type="fork",
                actor_id=user_id,
                recipient_id=original.user_id,
                target_skill_id=original.id,
                event_key=f"fork:{fork.id}",
            )

            return fork

        except IntegrityError:
            raise HTTPException(
                status_code=409,
                detail="Could not create fork.",
            )

    @staticmethod
    def _is_ancestor(candidate: Skill, skill: Skill) -> bool:
        """True if candidate is skill itself or appears in its parent chain."""

        seen: set[int] = set()
        current: Skill | None = skill

        while current is not None and current.id not in seen:
            if current.id == candidate.id:
                return True

            seen.add(current.id)
            current = current.parent_skill

        return False

    def _require_skill(self, skill_id: int):
        skill = self.repo.get_skill(skill_id)

        if not skill:
            raise HTTPException(
                status_code=404,
                detail="Skill not found.",
            )

        return skill

    def _require_visible_skill(
        self,
        skill_id: int,
        user_id: int | None,
    ):
        """Load a skill the user may see.

        Other people's private skills are treated as missing, like
        GET /skills/{id}, so their existence is not revealed.
        """

        skill = self.repo.get_skill(skill_id)

        if not skill or (
            not skill.is_public
            and (user_id is None or skill.user_id != user_id)
        ):
            raise HTTPException(
                status_code=404,
                detail="Skill not found.",
            )

        return skill

    def _require_comment(self, comment_id: int):
        comment = self.repo.get_comment(comment_id)

        if not comment:
            raise HTTPException(
                status_code=404,
                detail="Comment not found.",
            )

        return comment

    @staticmethod
    def _require_owner(owner_id: int, user_id: int):
        if owner_id != user_id:
            raise HTTPException(
                status_code=403,
                detail="You do not have permission to perform this action.",
            )