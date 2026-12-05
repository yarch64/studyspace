from datetime import UTC, datetime

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.rate_limit import rate_limit
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    needs_rehash,
    refresh_token_expiry,
    verify_password,
)
from app.models import RefreshToken, User
from app.schemas.user import LoginRequest, RegisterRequest, TokenResponse, UserRead
from app.services.activity import log_activity

router = APIRouter(prefix="/auth", tags=["auth"])

REFRESH_COOKIE_PATH = "/api/v1/auth"


def _set_refresh_cookie(response: Response, raw_token: str) -> None:
    response.set_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        value=raw_token,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 3600,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
        path=REFRESH_COOKIE_PATH,
    )


def _issue_tokens(db: Session, user: User) -> tuple[TokenResponse, str]:
    access_token, expires_in = create_access_token(user.id)
    raw_refresh = generate_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_refresh_token(raw_refresh),
            expires_at=refresh_token_expiry(),
        )
    )
    db.commit()
    db.refresh(user)
    payload = TokenResponse(
        access_token=access_token,
        expires_in=expires_in,
        user=UserRead.model_validate(user),
    )
    return payload, raw_refresh


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit(limit=5, window_seconds=300, scope="register"))],
)
def register(
    data: RegisterRequest, response: Response, db: Session = Depends(get_db)
) -> TokenResponse:
    existing = db.scalar(
        select(User).where(
            (func.lower(User.email) == data.email)
            | (func.lower(User.username) == data.username)
        )
    )
    if existing is not None:
        field = "email" if existing.email == data.email else "username"
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Пользователь с таким {field} уже существует",
        )

    user = User(
        username=data.username,
        email=data.email,
        password_hash=hash_password(data.password),
    )
    db.add(user)
    db.flush()
    log_activity(db, user.id, "user_registered")
    db.commit()
    db.refresh(user)

    payload, raw_refresh = _issue_tokens(db, user)
    _set_refresh_cookie(response, raw_refresh)
    return payload


@router.post(
    "/login",
    response_model=TokenResponse,
    dependencies=[Depends(rate_limit(limit=10, window_seconds=300, scope="login"))],
)
def login(
    data: LoginRequest, response: Response, db: Session = Depends(get_db)
) -> TokenResponse:
    user = db.scalar(select(User).where(func.lower(User.email) == data.email))
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный email или пароль",
        )
    if needs_rehash(user.password_hash):
        user.password_hash = hash_password(data.password)
    log_activity(db, user.id, "user_logged_in")
    db.commit()

    payload, raw_refresh = _issue_tokens(db, user)
    _set_refresh_cookie(response, raw_refresh)
    return payload


@router.post("/refresh", response_model=TokenResponse)
def refresh(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token: str | None = Cookie(default=None, alias=settings.REFRESH_COOKIE_NAME),
) -> TokenResponse:
    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh-токен отсутствует",
        )
    stored = db.scalar(
        select(RefreshToken).where(
            RefreshToken.token_hash == hash_refresh_token(refresh_token)
        )
    )
    now = datetime.now(UTC)
    if stored is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Недействительный refresh-токен",
        )
    if stored.revoked_at is not None:
        revoked_age = now - stored.revoked_at.replace(tzinfo=UTC)
        if revoked_age > timedelta(seconds=30):
            # Повторное использование старого токена — вероятная кража.
            db.query(RefreshToken).filter(
                RefreshToken.user_id == stored.user_id,
                RefreshToken.revoked_at.is_(None),
            ).update({RefreshToken.revoked_at: now})
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Сессия отозвана, войдите снова",
            )
        # Параллельные вкладки: токен только что ротирован, разрешаем ещё один обмен.
    if stored.expires_at.replace(tzinfo=UTC) < now:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Срок действия refresh-токена истёк",
        )
    user = db.get(User, stored.user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Пользователь не найден"
        )

    stored.revoked_at = now
    db.commit()

    payload, raw_refresh = _issue_tokens(db, user)
    _set_refresh_cookie(response, raw_refresh)
    return payload


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token: str | None = Cookie(default=None, alias=settings.REFRESH_COOKIE_NAME),
) -> Response:
    if refresh_token:
        stored = db.scalar(
            select(RefreshToken).where(
                RefreshToken.token_hash == hash_refresh_token(refresh_token)
            )
        )
        if stored is not None:
            db.delete(stored)
            db.commit()
    response.delete_cookie(settings.REFRESH_COOKIE_NAME, path=REFRESH_COOKIE_PATH)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response
