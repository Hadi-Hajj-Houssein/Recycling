"""Passwords, login tokens and the checks that decide who is asking."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from fastapi import Cookie, Depends, HTTPException, Response
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from config import IS_PRODUCTION, SECRET_KEY
from db_main import get_db
from models import Admin, Company, User

ALGORITHM = "HS256"
COOKIE = "ecocollect_session"
MODELS = {"user": User, "company": Company, "admin": Admin}

# New passwords use Argon2. bcrypt stays so that older accounts can still log in.
pwd_context = CryptContext(schemes=["argon2", "bcrypt"], deprecated=["bcrypt"])
_DUMMY_HASH = pwd_context.hash("no-such-account")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def check_password(password: str, hashed: str | None) -> bool:
    """Takes the same time whether or not the account exists."""
    try:
        ok = pwd_context.verify(password, hashed or _DUMMY_HASH)
    except ValueError:
        return False
    return ok and hashed is not None


def start_session(response: Response, role: str, account, minutes: int) -> None:
    expires = datetime.now(timezone.utc) + timedelta(minutes=minutes)
    token = jwt.encode(
        {"sub": str(account.id), "role": role, "ver": account.token_version, "exp": int(expires.timestamp())},
        SECRET_KEY, algorithm=ALGORITHM)
    response.set_cookie(COOKIE, token, httponly=True, samesite="lax", secure=IS_PRODUCTION, path="/",
                        max_age=minutes * 60)


def end_session(response: Response) -> None:
    response.delete_cookie(COOKIE, path="/", httponly=True, samesite="lax", secure=IS_PRODUCTION)


@dataclass
class Session_:
    role: str
    account: object


def current_session(token: str | None = Cookie(default=None, alias=COOKIE), db: Session = Depends(get_db)) -> Session_:
    if not token:
        raise HTTPException(401, "Please log in.")
    try:
        data = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        role, account_id, version = data["role"], int(data["sub"]), data["ver"]
        model = MODELS[role]
    except (JWTError, KeyError, ValueError):
        raise HTTPException(401, "Your session has ended. Please log in again.")
    account = db.get(model, account_id)
    if not account or account.token_version != version or not getattr(account, "is_active", True):
        raise HTTPException(401, "Your session has ended. Please log in again.")
    return Session_(role, account)


def _only(role: str):
    def check(session: Session_ = Depends(current_session)):
        if session.role != role:
            raise HTTPException(403, "Your account can't do this.")
        return session.account
    return check


current_user = _only("user")
current_company = _only("company")
current_admin = _only("admin")


def approved_company(company: Company = Depends(current_company)) -> Company:
    if company.approval != "approved":
        raise HTTPException(403, "Your company must be approved before it can handle pickups.")
    return company
