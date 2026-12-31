"""Admin only: approve companies, manage accounts, read messages, errors and page counts."""
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from db_main import get_db
from functionalities.auth import current_admin
from functionalities.notify import notify
from functionalities.schemas import Body
from models import Company, ContactMessage, ErrorEvent, PageView, Pickup, User

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(current_admin)])


@router.get("/overview")
def overview(db: Session = Depends(get_db)):
    since = datetime.now(timezone.utc).date() - timedelta(days=30)

    def count(model, *where):
        return db.scalar(select(func.count()).select_from(model).where(*where))
    return {"users": count(User, User.is_active), "companies": count(Company, Company.approval == "approved"),
            "waiting": count(Company, Company.approval == "pending", Company.is_active),
            "messages": count(ContactMessage, ContactMessage.resolved.is_(False)),
            "pickups": dict(db.execute(select(Pickup.status, func.count()).group_by(Pickup.status)).all()),
            "views": [{"path": p, "views": v} for p, v in db.execute(
                select(PageView.path, func.sum(PageView.views)).where(PageView.day >= since)
                .group_by(PageView.path).order_by(func.sum(PageView.views).desc()).limit(20)).all()],
            "errors": [{"id": e.id, "source": e.source, "path": e.path, "message": e.message, "count": e.count,
                        "last_seen": e.last_seen} for e in db.scalars(
                select(ErrorEvent).order_by(ErrorEvent.last_seen.desc()).limit(30)).all()]}


@router.get("/companies")
def companies(db: Session = Depends(get_db)):
    rows = db.scalars(select(Company).where(~Company.email.like("deleted-%@deleted.invalid"))
                      .order_by((Company.approval != "pending"), Company.id.desc()).limit(500)).all()
    return [{"id": c.id, "name": c.company_name, "email": c.email, "phone": c.phone_number or "",
             "address": c.address or "", "description": c.description or "", "areas": c.areas, "materials": c.materials,
             "approval": c.approval, "email_verified": c.email_verified, "created_at": c.created_at} for c in rows]


class Approval(Body):
    approval: Literal["approved", "rejected", "suspended"]


@router.post("/companies/{company_id}/approval")
def set_approval(company_id: int, body: Approval, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    company = db.get(Company, company_id)
    if not company or not company.is_active:
        raise HTTPException(404, "Company not found.")
    if company.approval != body.approval:
        company.approval = body.approval
        texts = {"approved": ("Your company is approved", "You can now receive pickup requests. Check that your areas and materials are filled in."),
                 "rejected": ("Your company was not approved", "Contact us if you think this is a mistake."),
                 "suspended": ("Your company is suspended", "You can't handle pickups for now. Contact us for details.")}
        notify(db, tasks, company, *texts[body.approval], "company_settings.html")
        db.commit()
    return {"approval": company.approval}


@router.get("/users")
def users(q: str = "", db: Session = Depends(get_db)):
    query = select(User).where(~User.email.like("deleted-%@deleted.invalid"))
    if q.strip():
        term = q.strip()[:100].replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.where(or_(User.email.ilike(f"%{term}%", escape="\\"), User.username.ilike(f"%{term}%", escape="\\")))
    return [{"id": u.id, "username": u.username, "email": u.email, "is_active": u.is_active,
             "email_verified": u.email_verified, "created_at": u.created_at}
            for u in db.scalars(query.order_by(User.id.desc()).limit(200)).all()]


class Active(Body):
    is_active: bool


@router.post("/users/{user_id}/active")
def set_active(user_id: int, body: Active, db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user or user.email.endswith("@deleted.invalid"):
        raise HTTPException(404, "User not found.")
    user.is_active = body.is_active
    user.token_version += 1
    db.commit()
    return {"is_active": user.is_active}


@router.get("/messages")
def messages(db: Session = Depends(get_db)):
    return [{"id": m.id, "name": m.name, "email": m.email, "topic": m.topic, "message": m.message,
             "resolved": m.resolved, "created_at": m.created_at} for m in db.scalars(
        select(ContactMessage).order_by(ContactMessage.resolved, ContactMessage.id.desc()).limit(200)).all()]


class Resolved(Body):
    resolved: bool


@router.post("/messages/{message_id}")
def resolve(message_id: int, body: Resolved, db: Session = Depends(get_db)):
    row = db.get(ContactMessage, message_id)
    if not row:
        raise HTTPException(404, "Message not found.")
    row.resolved = body.resolved
    db.commit()
    return {"resolved": row.resolved}
