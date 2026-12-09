"""Import every model so each one registers on Base.metadata."""

from app.models.category import Category
from app.models.collection import Collection, CollectionItem
from app.models.comment import Comment
from app.models.fork import Fork
from app.models.notification import Notification
from app.models.rating import Rating
from app.models.saved_skill import SavedSkill
from app.models.skill import Skill
from app.models.skill_version import SkillVersion
from app.models.tag import Tag
from app.models.user import User
from app.models.user_avatar import UserAvatar
from app.models.notification_preference import NotificationPreference
from app.models.workflow import Workflow

__all__ = [
    "Category",
    "Collection",
    "CollectionItem",
    "Comment",
    "Fork",
    "Notification",
    "Rating",
    "SavedSkill",
    "Skill",
    "SkillVersion",
    "Tag",
    "User",
    "UserAvatar",
    "Workflow",
]
