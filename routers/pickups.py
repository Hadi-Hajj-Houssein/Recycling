"""The pickup journey. Every status change happens here, and only here."""
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from config import TIMEZONE
from db_main import get_db
from functionalities.auth import Session_, approved_company, current_session, current_user
from functionalities.impact import points_for
from functionalities.notify import notify
from functionalities.schemas import Body, FutureTime, Phone, text
from models import Company, Pickup, PickupEvent, PointEntry, Recyclable_Item, User
from models.pickup import OPEN_STATUSES
from routers.items import item_out, photo_ids

router = APIRouter(prefix="/api/pickups", tags=["pickups"])


def when(value: datetime | None) -> str:
    return value.astimezone(ZoneInfo(TIMEZONE)).strftime("%a %d %b %Y at %H:%M") if value else "a time to be agreed"


def _own(db: Session, session: Session_):
    if session.role == "user":
        return Pickup.user_id == session.account.id
    if session.role == "company":
        return Pickup.company_id == session.account.id
    raise HTTPException(403, "Your account can't do this.")


def pickup_out(p: Pickup, role: str, photos: set[int], points: dict[int, int]) -> dict:
    items = [item_out(i, i.id in photos) for i in p.items] or p.released_items or []
    out = {"id": p.id, "status": p.status, "preferred_at": p.preferred_at, "scheduled_at": p.scheduled_at,
           "collected_at": p.collected_at, "created_at": p.created_at, "area": p.area, "notes": p.notes or "",
           "reason": p.reason or "", "items": items,
           "weight": round(sum((i.get("collected_weight") if i.get("collected_weight") is not None else i["weight"]) or 0
                               for i in items), 2),
           "events": [{"status": e.status, "actor": e.actor, "note": e.note or "", "at": e.created_at} for e in p.events]}
    # Contact details are shared only while the pickup is under way.
    active = p.status in OPEN_STATUSES
    if role == "user":
        out |= {"company": {"id": p.company_id, "name": p.company.company_name,
                            "phone": (p.company.phone_number or "") if active else ""},
                "address": p.address, "phone": p.phone or "", "points": points.get(p.id)}
    else:
        u = p.user
        name = " ".join(filter(None, [u.first_name, u.last_name])) or u.username
        show = p.status in ("accepted", "scheduled")
        out |= {"customer": name, "address": p.address if show else "", "phone": (p.phone or "") if show else ""}
    return out


def _render(db: Session, pickups: list[Pickup], role: str) -> list[dict]:
    photos = photo_ids(db, [i.id for p in pickups for i in p.items])
    ids = [p.id for p in pickups]
    points = dict(db.execute(select(PointEntry.pickup_id, PointEntry.points).where(PointEntry.pickup_id.in_(ids))).all()) if ids else {}
    return [pickup_out(p, role, photos, points) for p in pickups]


@router.get("")
def list_pickups(session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    rows = db.scalars(select(Pickup).where(_own(db, session)).options(
        selectinload(Pickup.items), selectinload(Pickup.events), selectinload(Pickup.user), selectinload(Pickup.company)
    ).order_by(Pickup.id.desc()).limit(500)).all()
    return _render(db, rows, session.role)


class NewPickup(Body):
    company_id: int
    item_ids: list[int] = Field(min_length=1, max_length=50)
    preferred_at: FutureTime
    address: text(5, 255)
    area: text(1, 120)
    phone: Phone = Field(min_length=6)
    notes: text(0, 500) = ""


def _set(db: Session, p: Pickup, status: str, actor: str, note: str = "") -> None:
    p.status = status
    db.add(PickupEvent(pickup_id=p.id, status=status, actor=actor, note=note))
    for item in p.items:
        item.status = status
        item.scheduled_date = p.scheduled_at.astimezone(timezone.utc).replace(tzinfo=None) if p.scheduled_at else None


def _release_items(p: Pickup) -> None:
    """Put the items back on the user's list so they can be offered to another company."""
    p.released_items = [{"type": i.type, "name": i.name, "weight": i.weight} for i in p.items]
    for item in list(p.items):
        item.pickup_id, item.company_id, item.status, item.scheduled_date = None, None, "pending", None


@router.post("", status_code=201)
def request_pickup(body: NewPickup, tasks: BackgroundTasks, user: User = Depends(current_user),
                   db: Session = Depends(get_db)):
    company = db.get(Company, body.company_id)
    if not company or company.approval != "approved" or not company.is_active:
        raise HTTPException(404, "That company isn't available.")
    ids = set(body.item_ids)
    items = db.scalars(select(Recyclable_Item).where(Recyclable_Item.id.in_(ids), Recyclable_Item.user_id == user.id)
                       .order_by(Recyclable_Item.id).with_for_update()).all()
    if len(items) != len(ids):
        raise HTTPException(404, "We couldn't find one of those items.")
    if any(i.pickup_id or i.status != "pending" for i in items):
        raise HTTPException(409, "One of those items is already part of a pickup.")
    refused = sorted({i.type for i in items} - set(company.materials))
    if refused:
        raise HTTPException(422, f"{company.company_name} doesn't accept {', '.join(refused)}.")
    p = Pickup(user_id=user.id, company_id=company.id, status="requested", preferred_at=body.preferred_at,
               address=body.address, area=body.area, phone=body.phone, notes=body.notes)
    db.add(p)
    db.flush()
    for item in items:
        item.pickup_id, item.company_id = p.id, company.id
    db.flush()
    db.refresh(p)
    _set(db, p, "requested", "user")
    notify(db, tasks, company, "New pickup request", f"Request #{p.id} in {p.area} for {when(p.preferred_at)}.",
           "user_requests.html")
    db.commit()
    return _render(db, [p], "user")[0]


def _load(db: Session, pickup_id: int, condition, allowed: tuple[str, ...]) -> Pickup:
    p = db.scalars(select(Pickup).where(Pickup.id == pickup_id, condition).with_for_update()).first()
    if not p:
        raise HTTPException(404, "We couldn't find that pickup.")
    if p.status not in allowed:
        raise HTTPException(409, f"This pickup is already {p.status}. Refresh the page to see the latest.")
    return p


class Reschedule(Body):
    at: FutureTime


@router.post("/{pickup_id}/reschedule")
def reschedule(pickup_id: int, body: Reschedule, tasks: BackgroundTasks, session: Session_ = Depends(current_session),
               db: Session = Depends(get_db)):
    """A user's new time goes back to the company to confirm. A company's new time is final."""
    p = _load(db, pickup_id, _own(db, session), OPEN_STATUSES)
    if session.role == "user":
        p.preferred_at, p.scheduled_at = body.at, None
        _set(db, p, "requested", "user", f"New time asked for: {when(body.at)}")
        notify(db, tasks, p.company, "New pickup time asked for", f"Pickup #{p.id}: {when(body.at)}.", "user_requests.html")
    else:
        if session.account.approval != "approved":
            raise HTTPException(403, "Your company must be approved before it can handle pickups.")
        p.scheduled_at = body.at
        _set(db, p, "scheduled", "company", f"New time: {when(body.at)}")
        notify(db, tasks, p.user, "Your pickup has a new time", f"{p.company.company_name} will come on {when(body.at)}.",
               "pickups.html")
    db.commit()
    return _render(db, [p], session.role)[0]


class Reason(Body):
    reason: text(3, 300)


@router.post("/{pickup_id}/cancel")
def cancel(pickup_id: int, body: Reason, tasks: BackgroundTasks, session: Session_ = Depends(current_session),
           db: Session = Depends(get_db)):
    allowed = OPEN_STATUSES if session.role == "user" else ("accepted", "scheduled")
    p = _load(db, pickup_id, _own(db, session), allowed)
    p.reason, p.scheduled_at = body.reason, None
    _set(db, p, "cancelled", session.role, body.reason)
    if session.role == "user":
        notify(db, tasks, p.company, "Pickup cancelled", f"Pickup #{p.id} was cancelled: {body.reason}", "pending_pickups.html")
    else:
        notify(db, tasks, p.user, "Pickup cancelled",
               f"{p.company.company_name} cancelled pickup #{p.id}: {body.reason}", "pickups.html")
    _release_items(p)
    db.commit()
    db.refresh(p)
    return _render(db, [p], session.role)[0]


class Accept(Body):
    at: FutureTime | None = None


@router.post("/{pickup_id}/accept")
def accept(pickup_id: int, body: Accept, tasks: BackgroundTasks, company: Company = Depends(approved_company),
           db: Session = Depends(get_db)):
    """With a time, the pickup is accepted and scheduled in one step. Without one, only accepted."""
    p = _load(db, pickup_id, Pickup.company_id == company.id, ("requested",))
    _set(db, p, "accepted", "company")
    if body.at:
        p.scheduled_at = body.at
        _set(db, p, "scheduled", "company")
        notify(db, tasks, p.user, "Your pickup is scheduled", f"{company.company_name} will come on {when(body.at)}.", "pickups.html")
    else:
        notify(db, tasks, p.user, "Your pickup was accepted", f"{company.company_name} will set a time soon.", "pickups.html")
    db.commit()
    return _render(db, [p], "company")[0]


@router.post("/{pickup_id}/decline")
def decline(pickup_id: int, body: Reason, tasks: BackgroundTasks, company: Company = Depends(approved_company),
            db: Session = Depends(get_db)):
    p = _load(db, pickup_id, Pickup.company_id == company.id, ("requested",))
    p.reason = body.reason
    _set(db, p, "declined", "company", body.reason)
    notify(db, tasks, p.user, "Your request was declined",
           f"{company.company_name}: {body.reason} Your items are back on your list, so you can ask another company.",
           "Recyclables.html")
    _release_items(p)
    db.commit()
    db.refresh(p)
    return _render(db, [p], "company")[0]


class Collected(Body):
    weights: dict[int, float] = Field(max_length=50)


@router.post("/{pickup_id}/collect")
def collect(pickup_id: int, body: Collected, tasks: BackgroundTasks, company: Company = Depends(approved_company),
            db: Session = Depends(get_db)):
    """The company confirms the real weight of every item. This is the only place points are created."""
    p = _load(db, pickup_id, Pickup.company_id == company.id, ("accepted", "scheduled"))
    if set(body.weights) != {i.id for i in p.items}:
        raise HTTPException(422, "Enter a weight for every item. Use 0 for anything you didn't take.")
    if any(not 0 <= w <= 1000 for w in body.weights.values()):
        raise HTTPException(422, "Each weight must be between 0 and 1000 kg.")
    total = round(sum(body.weights.values()), 2)
    if total <= 0:
        raise HTTPException(422, "Nothing was collected. Cancel the pickup instead.")
    p.collected_at = datetime.now(timezone.utc)
    for item in p.items:
        item.collected_weight = body.weights[item.id]
    _set(db, p, "collected", "company")
    points = points_for(total)
    db.add(PointEntry(user_id=p.user_id, pickup_id=p.id, points=points, weight=total))
    notify(db, tasks, p.user, "Collected. Thank you!", f"{company.company_name} collected {total:g} kg. You earned {points} Ecopoints.",
           "history.html")
    db.commit()
    return _render(db, [p], "company")[0]
