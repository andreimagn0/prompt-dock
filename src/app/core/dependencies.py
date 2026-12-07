"""Reusable FastAPI dependencies."""

import time
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.auth import set_login_cookie
from app.core.database import get_db
from app.core.settings import settings
from app.models.user import User

DbSession = Annotated[Session, Depends(get_db)]

bearer = HTTPBearer(auto_error=False)


def _user_from_token(
    request: Request,
    response: Response,
    creds: HTTPAuthorizationCredentials | None,
    db: Session,
    renew: bool = True,
) -> User | None:
    """Find the user from the Authorization header, or from the login cookie.

    Sliding session: once a cookie login is past half its lifetime, send a fresh cookie, so active users stay logged in and idle ones time out.
    """

    token = creds.credentials if creds else request.cookies.get("access_token")
    if token is None:
        return None
    try:
        payload = jwt.decode(
            token,
            settings.secret_key,
            algorithms=[settings.algorithm],
            options={"require": ["exp", "sub"]},
        )
        user = db.get(User, int(payload["sub"]))
    except Exception:
        return None

    half_lifetime = settings.access_token_expire_minutes * 60 / 2
    if renew and user and not creds and payload["exp"] - time.time() < half_lifetime:
        set_login_cookie(response, user.id)

    return user


def get_current_user(
        request: Request,
        response: Response,
        creds: HTTPAuthorizationCredentials | None = Depends(bearer),
        db: Session = Depends(get_db)
    ) -> User:

    user = _user_from_token(request, response, creds, db)
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return user


def get_current_user_without_renewing(
        request: Request,
        response: Response,
        creds: HTTPAuthorizationCredentials | None = Depends(bearer),
        db: Session = Depends(get_db)
    ) -> User:

    """Like get_current_user, but never renews the login cookie. For checks the
    page makes on its own (like the notification bell), so an idle tab still
    times out"""

    user = _user_from_token(request, response, creds, db, renew=False)
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return user


def get_optional_user(
        request: Request,
        response: Response,
        creds: HTTPAuthorizationCredentials | None = Depends(bearer),
        db: Session = Depends(get_db)
    ) -> User | None:

    """Like get_current_user, but returns None instead of a 401 when there is no valid token"""

    return _user_from_token(request, response, creds, db)
