import logging
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.auth import clear_login_cookie, verify_password
from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.repository import user as user_repo
from app.repository.skill import list_public_skills, list_user_skills
from app.schemas.skill import SkillList
from app.schemas.user import UserPublic, UserResponse, UserUpdate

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
) -> UserPublic:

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
