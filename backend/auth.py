import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import User

_hasher = PasswordHasher()
_bearer = HTTPBearer(auto_error=False)

# Ephemeral dev fallback ensures no hardcoded secret is committed to source control.
_DEV_FALLBACK_SECRET = secrets.token_urlsafe(32)


def _secret_key() -> str:
    return os.getenv("JWT_SECRET_KEY") or _DEV_FALLBACK_SECRET


def _algorithm() -> str:
    return os.getenv("JWT_ALGORITHM", "HS256")


def access_token_expire_minutes() -> int:
    return int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))


def refresh_token_expire_days() -> int:
    return int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "7"))


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return _hasher.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def create_token(
    user_id: int,
    token_type: Literal["access", "refresh"] = "access",
    expires_delta: timedelta | None = None,
) -> str:
    now = datetime.now(timezone.utc)
    if expires_delta is None:
        if token_type == "access":
            expires_delta = timedelta(minutes=access_token_expire_minutes())
        else:
            expires_delta = timedelta(days=refresh_token_expire_days())
    payload = {
        "sub": str(user_id),
        "type": token_type,
        "iat": int(now.timestamp()),
        "exp": int((now + expires_delta).timestamp()),
        "jti": secrets.token_hex(8),
    }
    return jwt.encode(payload, _secret_key(), algorithm=_algorithm())


def create_token_pair(user_id: int) -> dict[str, str | int]:
    minutes = access_token_expire_minutes()
    return {
        "access_token": create_token(user_id, "access", timedelta(minutes=minutes)),
        "refresh_token": create_token(user_id, "refresh", timedelta(days=refresh_token_expire_days())),
        "token_type": "bearer",
        "expires_in": minutes * 60,
    }


def decode_token(token: str, expected_type: Literal["access", "refresh"] = "access") -> int:
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, _secret_key(), algorithms=[_algorithm()])
    except jwt.PyJWTError as exc:
        raise credentials_error from exc

    if payload.get("type") != expected_type:
        raise credentials_error

    sub = payload.get("sub")
    if sub is None:
        raise credentials_error
    try:
        return int(sub)
    except ValueError as exc:
        raise credentials_error from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id = decode_token(credentials.credentials, expected_type="access")
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user
