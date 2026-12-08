import logging
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Query, Response, UploadFile
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.auth import clear_login_cookie, verify_password
from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.repository import user as user_repo
from app.repository.skill import list_public_skills, list_user_skills
from app.schemas.skill import SkillList
from app.schemas.user import UserProfile, UserResponse, UserUpdate

router = APIRouter()
logger = logging.getLogger(__name__)

# GET / PUT / DELETE /api/users/me: view, update, or delete your own profile (needs a token)

@router.get("/users/me")
def profile(
    current_user: Annotated[User, Depends(get_current_user)]
) -> UserResponse:
    return current_user

@router.put("/users/me")
def update_profile(
    data: UserUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)]
) -> UserResponse:

    if not verify_password(data.current_password, current_user.password_hash):
        raise HTTPException(status_code=401, detail="Current password is incorrect")

    if data.username and data.username != current_user.username and user_repo.username_taken(db, data.username):
        raise HTTPException(status_code=409, detail="Username already taken")

    if data.email and data.email != current_user.email and user_repo.email_taken(db, data.email):
        raise HTTPException(status_code=409, detail="Email already taken")

    # Existing tokens stay valid until they expire after a password change.
    try:
        return user_repo.update_user(
            db, current_user, data.username, data.email, data.new_password
        )
    except IntegrityError:
        # another request took the username or email after the checks above
        raise HTTPException(status_code=409, detail="Username or email already taken")

@router.delete("/users/me")
def delete_profile(
    response: Response,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:

    user_id = current_user.id
    try:
        user_repo.delete_user(db, current_user)
    except SQLAlchemyError as exc:
        # The repository rolled back, so nothing was deleted. Log the error
        # type only; the client gets a generic message.
        logger.error("Account deletion failed for user %s: %s", user_id, type(exc).__name__)
        raise HTTPException(status_code=500, detail="Could not delete account. Please try again.")

    # The JWT now points at a user that no longer exists, so it fails with 401.
    # Also clear the login cookie so the browser drops it.
    clear_login_cookie(response)
    return {"message": "Account deleted successfully"}

# PUT / DELETE /api/users/me/avatar: set or remove your profile picture (needs a token)

AVATAR_MAX_BYTES = 2 * 1024 * 1024


def image_type(data: bytes) -> str | None:
    """The image type from the file's first bytes, never from what the browser says,
    so nothing but a real PNG, JPEG or WebP is stored and served back."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


@router.put("/users/me/avatar")
def upload_avatar(
    file: UploadFile,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> UserResponse:
    data = file.file.read(AVATAR_MAX_BYTES + 1)
    if len(data) > AVATAR_MAX_BYTES:
        raise HTTPException(status_code=413, detail="Use an image under 2 MB.")
    content_type = image_type(data)
    if content_type is None:
        raise HTTPException(status_code=400, detail="Use a PNG, JPEG or WebP image.")

    return user_repo.set_avatar(db, current_user, data, content_type)


@router.delete("/users/me/avatar")
def remove_avatar(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> UserResponse:
    return user_repo.remove_avatar(db, current_user)


# GET /api/users/me/skills: your own skills, private ones included, newest first (needs a token)
# declared before /users/{id} so "me" is not read as a user id
@router.get("/users/me/skills")
def my_skills(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    page: Annotated[int, Query(ge=1)] = 1,
    limit: Annotated[int, Query(ge=1, le=100)] = 10,
) -> SkillList:
    skills, total = list_user_skills(db, current_user.id, page=page, limit=limit)

    return SkillList(data=skills, page=page, limit=limit, total=total)

# GET /api/users/{id}: public profile, no email shown
@router.get("/users/{id}")
def public_profile(
    id: int, 
    db: Annotated[Session, Depends(get_db)]
) -> UserProfile:

    user = user_repo.get_user(db, id)
    if not user: 
        raise HTTPException(status_code=404, detail="User not found")

    return user


@router.get("/users/{id}/skills")
def user_skills(
    id: int,
    db: Annotated[Session, Depends(get_db)],
    page: Annotated[int, Query(ge=1)] = 1,
    limit: Annotated[int, Query(ge=1, le=100)] = 10,
) -> SkillList:
    if not user_repo.get_user(db, id): 
        raise HTTPException(status_code=404, detail="User not found")

    skills, total = list_public_skills(
        db, user_id=id, page=page, limit=limit
    )

    return SkillList(
        data=skills, 
        page=page, 
        limit=limit,
        total=total
    )


# GET /api/users/{id}/avatar: anyone's profile picture. The frontend adds
# ?v=<avatar_updated_at> to the address, so a changed picture is a new address.
@router.get("/users/{id}/avatar")
def get_avatar(id: int, db: Annotated[Session, Depends(get_db)]) -> Response:
    avatar = user_repo.get_avatar(db, id)
    if avatar is None:
        raise HTTPException(status_code=404, detail="No profile picture")

    return Response(
        content=avatar.image,
        media_type=avatar.content_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )
