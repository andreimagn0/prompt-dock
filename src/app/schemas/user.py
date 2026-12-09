from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field

# one rule for every password a user chooses (register and password change).
# Login and current_password are not checked, so older accounts can still sign in.
PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 128


def _letter_and_number(password: str) -> str:
    if not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        raise ValueError("Password must contain at least one letter and one number")
    return password


Password = Annotated[
    str,
    Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH),
    AfterValidator(_letter_and_number),
]

# create new user
# prevent username from contaiing @
class UserRegister(BaseModel):
    username: str = Field(min_length=3, max_length=30, pattern=r"^[A-Za-z0-9_]+$")
    email: EmailStr
    password: Password

# login existing user
class UserLogin(BaseModel):
    identifier: str # This can be either username or email
    password: str

# update user details; current_password is always required, new_password is optional
# id, password_hash, created_at, and other unknown fields are ignored.
class UserUpdate(BaseModel):
    current_password: str
    username: str | None = Field(default=None, min_length=3, max_length=30, pattern=r"^[A-Za-z0-9_]+$")
    email: EmailStr | None = None
    new_password: Password | None = None

# what others see of a user's profile
class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True) # lets this read from a SQLAlchemy object
    id: int
    username: str
    created_at: datetime

# a profile page: UserPublic plus when the picture last changed (None without
# one), which the frontend adds to the picture's address so a new one shows
class UserProfile(UserPublic):
    avatar_updated_at: datetime | None = None

# what the user sees of their own profile + UserProfile
class UserResponse(UserProfile):
    email: str
    