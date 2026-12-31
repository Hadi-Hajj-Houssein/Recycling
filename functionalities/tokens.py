"""One-time codes and links. Only a keyed hash is stored."""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from config import SECRET_KEY
from models import EmailToken

MAX_ATTEMPTS = 5


def _hash(value: str) -> str:
    return hmac.new(SECRET_KEY.encode(), value.encode(), hashlib.sha256).hexdigest()


def _store(db, role, account_id, purpose, value, minutes, new_email=None):
    db.execute(delete(EmailToken).where(EmailToken.role == role, EmailToken.account_id == account_id,
                                        EmailToken.purpose == purpose))
    db.add(EmailToken(role=role, account_id=account_id, purpose=purpose, code_hash=_hash(value), new_email=new_email,
                      expires_at=datetime.now(timezone.utc) + timedelta(minutes=minutes)))
    db.commit()


def new_code(db: Session, role: str, account_id: int, purpose: str, new_email: str | None = None) -> str:
    code = f"{secrets.randbelow(1_000_000):06d}"
    _store(db, role, account_id, purpose, code, 15, new_email)
    return code


def use_code(db: Session, role: str, account_id: int, purpose: str, code: str) -> EmailToken | None:
    row = db.scalars(select(EmailToken).where(
        EmailToken.role == role, EmailToken.account_id == account_id, EmailToken.purpose == purpose
    ).with_for_update()).first()
    if not row or row.expires_at < datetime.now(timezone.utc) or row.attempts >= MAX_ATTEMPTS:
        db.rollback()
        return None
    if not hmac.compare_digest(row.code_hash, _hash(code)):
        row.attempts += 1
        db.commit()
        return None
    db.delete(row)
    db.flush()
    return row


def new_link(db: Session, role: str, account_id: int) -> str:
    token = secrets.token_urlsafe(32)
    _store(db, role, account_id, "reset", token, 45)
    return token


def use_link(db: Session, token: str) -> EmailToken | None:
    row = db.scalars(select(EmailToken).where(
        EmailToken.purpose == "reset", EmailToken.code_hash == _hash(token)).with_for_update()).first()
    if not row or row.expires_at < datetime.now(timezone.utc):
        db.rollback()
        return None
    db.delete(row)
    db.flush()
    return row
