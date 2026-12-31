"""Sign-up, verification, login, password reset, settings and account deletion."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from pydantic import Field
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import config
from db_main import get_db
from functionalities import limits, mail, tokens
from functionalities.auth import (COOKIE, MODELS, Session_, check_password, current_session, end_session, hash_password,
                                  start_session)
from functionalities.schemas import DAYS, Body, Code, Email, Material, Password, Phone, text
from models import (Admin, Company, EmailToken, ItemPhoto, Notification, Pickup, PickupEvent, Recyclable_Item, User)
from models.pickup import OPEN_STATUSES

router = APIRouter(prefix="/api", tags=["account"])


def find_by_email(db: Session, email: str):
    """Older accounts may have capital letters in their email, so compare in lower case."""
    for role, model in (("user", User), ("company", Company), ("admin", Admin)):
        account = db.scalars(select(model).where(func.lower(model.email) == email.lower())
                             .order_by(model.id)).first()
        if account:
            return role, account
    return None, None


def send_verification(db: Session, role: str, account) -> bool:
    code = tokens.new_code(db, role, account.id, "verify")
    return mail.send(account.email, "Your EcoCollect code",
                     f"Your verification code is {code}\n\nIt works for 15 minutes. "
                     "If you didn't create an account, ignore this email.")


class UserSignup(Body):
    username: text(3, 30)
    email: Email
    password: Password
    accept_terms: Literal[True]


class CompanySignup(Body):
    company_name: text(3, 120)
    email: Email
    password: Password
    accept_terms: Literal[True]


def _create(db: Session, request: Request, role: str, account, password: str):
    limits.hit(db, 30, 60, "signup", limits.client_ip(request))
    if find_by_email(db, account.email)[1]:
        raise HTTPException(409, "An account with this email already exists. Try logging in.")
    account.password = hash_password(password)
    account.email_verified = not config.REQUIRE_EMAIL_VERIFICATION
    db.add(account)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account with this email already exists. Try logging in.")
    if account.email_verified:
        return {"verify": False}
    return {"verify": True, "email_sent": send_verification(db, role, account)}


@router.post("/signup/user", status_code=201)
def signup_user(body: UserSignup, request: Request, db: Session = Depends(get_db)):
    if db.scalar(select(User.id).where(func.lower(User.username) == body.username.lower())):
        raise HTTPException(409, "That username is taken.")
    return _create(db, request, "user", User(email=body.email, username=body.username, amount=0.0), body.password)


@router.post("/signup/company", status_code=201)
def signup_company(body: CompanySignup, request: Request, db: Session = Depends(get_db)):
    if db.scalar(select(Company.id).where(func.lower(Company.company_name) == body.company_name.lower())):
        raise HTTPException(409, "A company with that name already exists.")
    return _create(db, request, "company", Company(email=body.email, company_name=body.company_name), body.password)


class EmailOnly(Body):
    email: Email


class Verify(Body):
    email: Email
    code: Code


@router.post("/verify/resend")
def resend(body: EmailOnly, request: Request, db: Session = Depends(get_db)):
    limits.hit(db, 5, 30, "resend", body.email)
    limits.hit(db, 20, 60, "resend-ip", limits.client_ip(request))
    role, account = find_by_email(db, body.email)
    if account and role != "admin" and not account.email_verified:
        if not send_verification(db, role, account):
            raise HTTPException(503, "We couldn't send the email. Please try again in a few minutes.")
    return {"message": "If that account needs a code, it is on its way."}


@router.post("/verify")
def verify(body: Verify, request: Request, db: Session = Depends(get_db)):
    limits.hit(db, 30, 60, "verify-ip", limits.client_ip(request))
    role, account = find_by_email(db, body.email)
    if not account or role == "admin" or not tokens.use_code(db, role, account.id, "verify", body.code):
        raise HTTPException(400, "That code is wrong or has expired.")
    account.email_verified = True
    db.commit()
    return {"message": "Email verified."}


class Login(Body):
    email: Email
    password: str = Field(min_length=1, max_length=128)
    remember: bool = False


@router.post("/login")
def login(body: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    ip = limits.client_ip(request)
    limits.hit(db, 8, 15, "login", body.email, ip)
    limits.hit(db, 40, 15, "login-ip", ip)
    limits.hit(db, 60, 60, "login-email", body.email)
    role, account = find_by_email(db, body.email)
    if not check_password(body.password, account.password if account else None):
        raise HTTPException(401, "Wrong email or password.")
    if not getattr(account, "is_active", True):
        raise HTTPException(403, "This account is suspended. Contact us if you think this is a mistake.")
    if config.REQUIRE_EMAIL_VERIFICATION and role != "admin" and not account.email_verified:
        raise HTTPException(403, {"code": "verify_email", "message": "Verify your email first."})
    if not account.password.startswith("$argon2"):
        account.password = hash_password(body.password)
        db.commit()
    limits.clear(db, "login", body.email, ip)
    minutes = config.SESSION_REMEMBER_DAYS * 1440 if body.remember and role != "admin" else config.SESSION_MINUTES
    start_session(response, role, account, minutes)
    return {"role": role}


@router.post("/logout")
def logout(response: Response, session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    """Ends every session of the account, so a copied login stops working too."""
    session.account.token_version += 1
    db.commit()
    end_session(response)
    return {"message": "Logged out."}


@router.post("/password/forgot")
def forgot(body: EmailOnly, request: Request, db: Session = Depends(get_db)):
    limits.hit(db, 3, 30, "forgot", body.email)
    limits.hit(db, 15, 60, "forgot-ip", limits.client_ip(request))
    role, account = find_by_email(db, body.email)
    if account and getattr(account, "is_active", True):
        link = f"{config.PUBLIC_URL}/reset-password.html#token={tokens.new_link(db, role, account.id)}"
        mail.send(account.email, "Reset your EcoCollect password",
                  f"Open this link to choose a new password:\n{link}\n\nIt works once, for 45 minutes. "
                  "If you didn't ask for this, ignore this email.")
    return {"message": "If an account uses that email, a reset link is on its way."}


class Reset(Body):
    token: str = Field(min_length=20, max_length=100)
    password: Password


@router.post("/password/reset")
def reset(body: Reset, request: Request, db: Session = Depends(get_db)):
    limits.hit(db, 20, 60, "reset-ip", limits.client_ip(request))
    row = tokens.use_link(db, body.token)
    account = db.get(MODELS[row.role], row.account_id) if row else None
    if not account:
        raise HTTPException(400, "This link has expired or was already used. Ask for a new one.")
    account.password = hash_password(body.password)
    account.token_version += 1
    if row.role != "admin":
        account.email_verified = True  # the link proves the person owns the address
    db.commit()
    return {"message": "Password changed. You can log in now."}


# ---------- settings ----------

def profile(session: Session_) -> dict:
    a = session.account
    base = {"role": session.role, "id": a.id, "email": a.email}
    if session.role == "user":
        base |= {"name": a.first_name or a.username, "username": a.username, "first_name": a.first_name or "",
                 "last_name": a.last_name or "", "phone_number": a.phone_number or "", "location": a.location or "",
                 "area": a.area or "", "latitude": a.latitude, "longitude": a.longitude,
                 "on_leaderboard": a.on_leaderboard, "email_updates": a.email_updates}
    elif session.role == "company":
        base |= {"name": a.company_name, "company_name": a.company_name, "phone_number": a.phone_number or "",
                 "address": a.address or "", "description": a.description or "", "areas": a.areas,
                 "materials": a.materials, "opening_hours": a.opening_hours, "approval": a.approval,
                 "email_updates": a.email_updates}
    else:
        base |= {"name": "Admin"}
    return base


@router.get("/me")
def me(session: Session_ = Depends(current_session)):
    return profile(session)


@router.get("/session")
def session_role(token: str | None = Cookie(default=None, alias=COOKIE), db: Session = Depends(get_db)):
    """For public pages: says who is logged in, without an error when nobody is."""
    try:
        return {"role": current_session(token, db).role}
    except HTTPException:
        return {"role": None}


class UserProfile(Body):
    username: text(3, 30)
    first_name: text(0, 80) = ""
    last_name: text(0, 80) = ""
    phone_number: Phone = ""
    location: text(0, 255) = ""
    area: text(0, 120) = ""
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class Hours(Body):
    open: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    close: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")


class CompanyProfile(Body):
    company_name: text(3, 120)
    phone_number: Phone = ""
    address: text(0, 255) = ""
    description: text(0, 1000) = ""
    areas: list[text(1, 80)] = Field(default=[], max_length=30)
    materials: list[Material] = Field(default=[], max_length=6)
    opening_hours: dict[Literal[DAYS], Hours] = {}


@router.put("/me/user")
def update_user(body: UserProfile, session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    if session.role != "user":
        raise HTTPException(403, "Your account can't do this.")
    if db.scalar(select(User.id).where(func.lower(User.username) == body.username.lower(),
                                       User.id != session.account.id)):
        raise HTTPException(409, "That username is taken.")
    for key, value in body.model_dump().items():
        setattr(session.account, key, value)
    db.commit()
    return profile(session)


@router.put("/me/company")
def update_company(body: CompanyProfile, session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    if session.role != "company":
        raise HTTPException(403, "Your account can't do this.")
    if db.scalar(select(Company.id).where(func.lower(Company.company_name) == body.company_name.lower(),
                                          Company.id != session.account.id)):
        raise HTTPException(409, "A company with that name already exists.")
    for day, hours in body.opening_hours.items():
        if hours.open >= hours.close:
            raise HTTPException(422, "Closing time must be after opening time.")
    data = body.model_dump()
    data["areas"] = list(dict.fromkeys(data["areas"]))
    data["materials"] = list(dict.fromkeys(data["materials"]))
    for key, value in data.items():
        setattr(session.account, key, value)
    db.commit()
    return profile(session)


class Preferences(Body):
    email_updates: bool
    on_leaderboard: bool | None = None


@router.put("/me/preferences")
def preferences(body: Preferences, session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    if session.role == "admin":
        raise HTTPException(403, "Your account can't do this.")
    session.account.email_updates = body.email_updates
    if session.role == "user" and body.on_leaderboard is not None:
        session.account.on_leaderboard = body.on_leaderboard
    db.commit()
    return profile(session)


class ChangePassword(Body):
    current_password: str = Field(max_length=128)
    new_password: Password


def _confirm_password(db, session, password):
    limits.hit(db, 8, 15, "confirm", session.role, str(session.account.id))
    if not check_password(password, session.account.password):
        raise HTTPException(400, "Your current password is wrong.")


@router.post("/me/password")
def change_password(body: ChangePassword, response: Response, session: Session_ = Depends(current_session),
                    db: Session = Depends(get_db)):
    _confirm_password(db, session, body.current_password)
    if body.current_password == body.new_password:
        raise HTTPException(400, "Choose a password you aren't using now.")
    session.account.password = hash_password(body.new_password)
    session.account.token_version += 1
    db.commit()
    start_session(response, session.role, session.account, config.SESSION_MINUTES)
    return {"message": "Password changed. Other devices were logged out."}


class ChangeEmail(Body):
    email: Email
    password: str = Field(max_length=128)


@router.post("/me/email")
def change_email(body: ChangeEmail, session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    """The address changes only after the code sent to the new one is entered."""
    _confirm_password(db, session, body.password)
    if find_by_email(db, body.email)[1]:
        raise HTTPException(409, "That email can't be used.")
    code = tokens.new_code(db, session.role, session.account.id, "change_email", body.email)
    if not mail.send(body.email, "Confirm your new email", f"Your code is {code}\n\nIt works for 15 minutes."):
        raise HTTPException(503, "We couldn't send the email. Please try again in a few minutes.")
    return {"message": "We sent a code to the new address."}


class ConfirmCode(Body):
    code: Code


@router.post("/me/email/confirm")
def confirm_email(body: ConfirmCode, session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    row = tokens.use_code(db, session.role, session.account.id, "change_email", body.code)
    if not row:
        raise HTTPException(400, "That code is wrong or has expired.")
    if find_by_email(db, row.new_email)[1]:
        db.rollback()
        raise HTTPException(409, "That email can't be used.")
    session.account.email = row.new_email
    db.commit()
    return profile(session)


@router.get("/me/export")
def export(session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    a = session.account
    if session.role == "admin":
        raise HTTPException(403, "Your account can't do this.")
    key = "user_id" if session.role == "user" else "company_id"
    pickups = db.scalars(select(Pickup).where(getattr(Pickup, key) == a.id).order_by(Pickup.id)).all()
    items = db.scalars(select(Recyclable_Item).where(Recyclable_Item.user_id == a.id)).all() if key == "user_id" else []
    return {"exported_at": datetime.now(timezone.utc), "profile": profile(session),
            "items": [{"type": i.type, "name": i.name, "notes": i.desc, "quantity": i.quantity, "weight_kg": i.weight,
                       "status": i.status, "logged_at": i.date} for i in items],
            "pickups": [{"id": p.id, "status": p.status, "scheduled_at": p.scheduled_at, "collected_at": p.collected_at,
                         "address": p.address if key == "user_id" or p.status in OPEN_STATUSES else None}
                        for p in pickups]}


class DeleteAccount(Body):
    password: str = Field(max_length=128)


@router.post("/me/delete")
def delete_account(body: DeleteAccount, response: Response, session: Session_ = Depends(current_session),
                   db: Session = Depends(get_db)):
    """Removes personal data. Collected weights stay, without a name, so the other side's records add up."""
    if session.role == "admin":
        raise HTTPException(403, "Admin accounts are removed from the command line.")
    _confirm_password(db, session, body.password)
    a, role = session.account, session.role
    key = Pickup.user_id if role == "user" else Pickup.company_id
    for p in db.scalars(select(Pickup).where(key == a.id, Pickup.status.in_(OPEN_STATUSES)).with_for_update()).all():
        p.status, p.reason = "cancelled", "The account was closed."
        db.add(PickupEvent(pickup_id=p.id, status="cancelled", actor=role, note=p.reason))
        other = {"company_id": p.company_id} if role == "user" else {"user_id": p.user_id}
        db.add(Notification(**other, title="Pickup cancelled", body=f"Pickup #{p.id} was cancelled: the account was closed.",
                            link="pending_pickups.html" if role == "user" else "pickups.html"))
        p.released_items = [{"type": i.type, "name": i.name if role == "company" else "Removed", "weight": i.weight}
                            for i in p.items]
        for item in list(p.items):
            item.pickup_id, item.company_id, item.status, item.scheduled_date = None, None, "pending", None
    db.flush()
    if role == "user":
        mine = select(Recyclable_Item.id).where(Recyclable_Item.user_id == a.id)
        db.execute(delete(ItemPhoto).where(ItemPhoto.item_id.in_(mine)))
        db.execute(update(Recyclable_Item).where(Recyclable_Item.user_id == a.id).values(name="Removed", desc=""))
        db.execute(update(Pickup).where(Pickup.user_id == a.id).values(address="", phone=None, notes=None))
        a.username, a.first_name, a.last_name = f"deleted-{a.id}", None, None
        a.location = a.latitude = a.longitude = a.area = None
        a.on_leaderboard = False
        db.execute(delete(Notification).where(Notification.user_id == a.id))
    else:
        a.company_name, a.address, a.description = f"Closed company {a.id}", None, None
        a.areas, a.materials, a.opening_hours, a.approval = [], [], {}, "rejected"
        db.execute(delete(Notification).where(Notification.company_id == a.id))
    db.execute(delete(EmailToken).where(EmailToken.role == role, EmailToken.account_id == a.id))
    a.email, a.password = f"deleted-{role}-{a.id}@deleted.invalid", "!"
    a.phone_number, a.is_active, a.email_updates = None, False, False
    a.token_version += 1
    db.commit()
    end_session(response)
    return {"message": "Your account is deleted."}


# ---------- notifications ----------

def _mine(session: Session_):
    if session.role == "user":
        return Notification.user_id == session.account.id
    if session.role == "company":
        return Notification.company_id == session.account.id
    raise HTTPException(403, "Your account can't do this.")


@router.get("/notifications")
def notifications(session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    if session.role == "admin":
        return {"unread": 0, "items": []}
    rows = db.scalars(select(Notification).where(_mine(session)).order_by(Notification.id.desc()).limit(30)).all()
    unread = db.scalar(select(func.count()).select_from(Notification).where(_mine(session), Notification.read.is_(False)))
    return {"unread": unread, "items": [{"id": n.id, "title": n.title, "body": n.body, "link": n.link, "read": n.read,
                                         "created_at": n.created_at} for n in rows]}


@router.post("/notifications/read")
def mark_read(session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(_mine(session)).values(read=True))
    db.commit()
    return {"unread": 0}
