from datetime import datetime, timedelta, timezone
import jwt
from fastapi import Response
from pwdlib import PasswordHash
from .settings import settings

password_hash = PasswordHash.recommended()

def hash_password(password: str) -> str:
    return password_hash.hash(password)

def verify_password(password: str, hashed: str) -> bool:
    return password_hash.verify(password, hashed)

def create_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)

    encoded_jwt = jwt.encode(
        {"sub": str(user_id), "exp": expire},
        settings.secret_key, 
        algorithm=settings.algorithm)

    return encoded_jwt


def set_login_cookie(response: Response, user_id: int) -> None:
    """Give the user a new token in the HttpOnly login cookie."""

    response.set_cookie(
        key="access_token",
        value=create_access_token(user_id),
        httponly=True,
        samesite="lax",
        secure=settings.secure_cookies,
        max_age=settings.access_token_expire_minutes * 60,
    )


def clear_login_cookie(response: Response) -> None:
    """Delete the login cookie, matching the attributes used when it was set
    so browsers actually remove it."""

    response.delete_cookie(
        "access_token",
        httponly=True,
        samesite="lax",
        secure=settings.secure_cookies,
    )
