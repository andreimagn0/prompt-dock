import time
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Request, Response

from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.auth import clear_login_cookie, create_access_token, verify_password
from app.core.settings import settings
from app.repository import user as user_repo

from app.schemas.user import UserResponse, UserRegister, UserLogin

router = APIRouter()

# Block a login name from one IP address for 15 minutes after 5 wrong passwords.
# Keyed by name + IP so someone else can't lock a user out from their own network.
MAX_FAILED_LOGINS = 5
LOCKOUT_SECONDS = 15 * 60
failed_logins: dict[str, list[float]] = {}


def recent_failures(identifier: str) -> list[float]:
    cutoff = time.monotonic() - LOCKOUT_SECONDS
    attempts = [t for t in failed_logins.get(identifier, []) if t > cutoff]
    failed_logins[identifier] = attempts
    return attempts

# POST /api/auth/register: create an account (hash the password, 409 if the email or username is taken)

@router.post("/auth/register", status_code=201)
def register(
    data: UserRegister,
    db: Annotated[Session, Depends(get_db)]
) -> UserResponse:

    if user_repo.username_taken(db, data.username) or user_repo.email_taken(db, data.email):
        raise HTTPException(status_code=409, detail="Email or username already taken")

    return user_repo.create_user(db, data.username, data.email, data.password)


@router.post("/auth/login", status_code=200)
def login(
    data: UserLogin,
    request: Request,
    response: Response,
    db: Annotated[Session, Depends(get_db)]
) -> dict:
    ip = request.client.host if request.client else "unknown"
    key = f"{data.identifier.lower()}|{ip}"
    if len(recent_failures(key)) >= MAX_FAILED_LOGINS:
        raise HTTPException(status_code=429, detail="Too many failed attempts. Try again in 15 minutes.")

    user = user_repo.get_user_by_login(db, data.identifier)

    if not user or not verify_password(data.password, user.password_hash):
        failed_logins[key].append(time.monotonic())
        raise HTTPException(status_code=401, detail="Incorrect username/email or password")

    failed_logins.pop(key, None)

    token = create_access_token(user.id)
    response.set_cookie(
        key="access_token", 
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.secure_cookies,
        max_age=settings.access_token_expire_minutes * 60,
    )

    return {"message": "Logged in"}

@router.post("/auth/logout", status_code=204)
def logout(response: Response) -> None:
    clear_login_cookie(response)