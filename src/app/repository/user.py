"""Database operations for users."""

from sqlalchemy import or_
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.auth import hash_password
from app.models.user import User
from app.models.user_avatar import UserAvatar


def get_user(db: Session, user_id: int) -> User | None:
    return db.get(User, user_id)


def get_user_by_login(db: Session, identifier: str) -> User | None:
    """Find a user by email or username."""
    return db.query(User).filter(or_(User.email == identifier, User.username == identifier)).first()


def username_taken(db: Session, username: str) -> bool:
    return db.query(User).filter(User.username == username).first() is not None


def email_taken(db: Session, email: str) -> bool:
    return db.query(User).filter(User.email == email).first() is not None


def create_user(db: Session, username: str, email: str, password: str) -> User:
    user = User(username=username, email=email, password_hash=hash_password(password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update_user(
    db: Session,
    user: User,
    username: str | None = None,
    email: str | None = None,
    new_password: str | None = None,
) -> User:
    """Change the given fields in one transaction. updated_at is set by the
    model's onupdate when any column actually changes.

    Raises IntegrityError if the username or email was taken by another
    request between the route's checks and this commit.
    """

    if username:
        user.username = username
    if email:
        user.email = email
    if new_password:
        user.password_hash = hash_password(new_password)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    db.refresh(user)
    return user


def delete_user(db: Session, user: User) -> None:
    """Delete the user and everything they own in one transaction.

    The ORM cascades on User remove their skills, comments, ratings, saved
    skills, versions, and fork records. Deleting their skills also removes
    other users' comments, ratings, saves, and fork records on those skills,
    and sets parent_skill_id to NULL on copies other users forked from them.
    If anything fails, nothing is deleted.
    """

    try:
        db.delete(user)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise


def set_avatar(db: Session, user: User, image: bytes, content_type: str) -> User:
    """Add or replace the user's profile picture."""
    if user.avatar is None:
        user.avatar = UserAvatar(image=image, content_type=content_type)
    else:
        user.avatar.image = image
        user.avatar.content_type = content_type
    db.commit()
    db.refresh(user)
    return user


def remove_avatar(db: Session, user: User) -> User:
    user.avatar = None  # delete-orphan removes the row
    db.commit()
    db.refresh(user)
    return user


def get_avatar(db: Session, user_id: int) -> UserAvatar | None:
    return db.get(UserAvatar, user_id)
