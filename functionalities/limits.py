"""Rate limits, stored in the database so they hold across workers and restarts."""
import hashlib
import hmac
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from config import SECRET_KEY, TRUSTED_PROXIES
from models import LoginAttempt


def client_ip(request: Request) -> str:
    if TRUSTED_PROXIES:
        hops = [h.strip() for h in request.headers.get("x-forwarded-for", "").split(",") if h.strip()]
        if len(hops) >= TRUSTED_PROXIES:
            return hops[-TRUSTED_PROXIES]
    return request.client.host if request.client else "unknown"


def _key(*parts: str) -> str:
    return hmac.new(SECRET_KEY.encode(), "|".join(parts).encode(), hashlib.sha256).hexdigest()


def hit(db: Session, limit: int, minutes: int, *parts: str) -> None:
    """Count one attempt and refuse it when the limit is passed."""
    key, now = _key(*parts), datetime.now(timezone.utc)
    db.add(LoginAttempt(key=key, created_at=now))
    db.commit()
    count = db.scalar(select(func.count()).select_from(LoginAttempt).where(
        LoginAttempt.key == key, LoginAttempt.created_at > now - timedelta(minutes=minutes)))
    if count > limit:
        raise HTTPException(429, f"Too many attempts. Please wait {minutes} minutes and try again.",
                            headers={"Retry-After": str(minutes * 60)})


def clear(db: Session, *parts: str) -> None:
    cutoff = datetime.now(timezone.utc) - timedelta(days=1)
    db.execute(delete(LoginAttempt).where((LoginAttempt.key == _key(*parts)) | (LoginAttempt.created_at < cutoff)))
    db.commit()
