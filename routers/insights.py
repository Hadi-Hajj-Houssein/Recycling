"""Companies list, points, leaderboard, impact, dashboards and reports. All figures come from the database."""
import csv
import io
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from config import TIMEZONE
from db_main import get_db
from functionalities import impact
from functionalities.auth import Session_, current_session, current_user
from models import Company, Pickup, PointEntry, Recyclable_Item, User

router = APIRouter(prefix="/api", tags=["insights"])
TZ = ZoneInfo(TIMEZONE)


@router.get("/companies")
def companies(_: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    rows = db.scalars(select(Company).where(Company.approval == "approved", Company.is_active)
                      .order_by(Company.company_name)).all()
    # Companies that haven't said what they accept can't take requests yet.
    return [{"id": c.id, "name": c.company_name, "description": c.description or "", "address": c.address or "",
             "phone": c.phone_number or "", "areas": c.areas, "materials": c.materials,
             "opening_hours": c.opening_hours} for c in rows if c.materials]


@router.get("/public/stats")
def public_stats(db: Session = Depends(get_db)):
    kg = db.scalar(select(func.coalesce(func.sum(PointEntry.weight), 0.0)))
    return {"collected_kg": round(float(kg), 1),
            "pickups": db.scalar(select(func.count()).select_from(PointEntry)),
            "companies": db.scalar(select(func.count()).select_from(Company).where(
                Company.approval == "approved", Company.is_active))}


@router.get("/dashboard")
def dashboard(session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    if session.role == "admin":
        raise HTTPException(403, "Your account can't do this.")
    key = "user_id" if session.role == "user" else "company_id"
    mine = getattr(Pickup, key) == session.account.id
    counts = dict(db.execute(select(Pickup.status, func.count()).where(mine).group_by(Pickup.status)).all())
    by_material = impact.collected_by_material(db, **{key: session.account.id})
    out = {"counts": counts, "by_material": by_material, "collected_kg": round(sum(by_material.values()), 2),
           "co2e_kg": round(sum(impact.co2e(m, w) for m, w in by_material.items()), 1)}
    if session.role == "user":
        out["points"] = db.scalar(select(func.coalesce(func.sum(PointEntry.points), 0))
                                  .where(PointEntry.user_id == session.account.id))
        out["logged"] = db.scalar(select(func.count()).select_from(Recyclable_Item).where(
            Recyclable_Item.user_id == session.account.id, Recyclable_Item.status == "pending"))
    return out


@router.get("/points")
def points(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(PointEntry, Company.company_name).join(Pickup, Pickup.id == PointEntry.pickup_id)
                      .join(Company, Company.id == Pickup.company_id).where(PointEntry.user_id == user.id)
                      .order_by(PointEntry.id.desc())).all()
    return {"total": sum(e.points for e, _ in rows), "per_kg": impact.POINTS_PER_KG,
            "entries": [{"points": e.points, "weight": e.weight, "company": name, "pickup_id": e.pickup_id,
                         "at": e.created_at} for e, name in rows]}


@router.get("/leaderboard")
def leaderboard(period: str = Query("all", pattern="^(all|month)$"), user: User = Depends(current_user),
                db: Session = Depends(get_db)):
    total = func.sum(PointEntry.points)
    query = select(User.id, User.username, total, func.sum(PointEntry.weight)).join(
        PointEntry, PointEntry.user_id == User.id).where(User.on_leaderboard, User.is_active)
    if period == "month":
        start = datetime.now(TZ).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        query = query.where(PointEntry.created_at >= start)
    rows = db.execute(query.group_by(User.id, User.username).order_by(total.desc(), User.id)).all()
    ranked, rank = [], 0
    for index, (uid, name, pts, kg) in enumerate(rows):
        if index == 0 or pts != rows[index - 1][2]:
            rank = index + 1
        ranked.append({"rank": rank, "name": name, "points": pts, "weight": round(float(kg), 1), "you": uid == user.id})
    return {"on_leaderboard": user.on_leaderboard, "top": ranked[:50], "you": next((r for r in ranked if r["you"]), None)}


@router.get("/impact")
def my_impact(user: User = Depends(current_user), db: Session = Depends(get_db)):
    weights = impact.collected_by_material(db, user_id=user.id)
    rows = [{"material": m, "weight": w, "factor": round(impact.factor(m), 3) if impact.factor(m) else None,
             "co2e": round(impact.co2e(m, w), 2) if impact.factor(m) else None} for m, w in weights.items()]
    return {"total_kg": round(sum(weights.values()), 2),
            "co2e_kg": round(sum(impact.co2e(m, w) for m, w in weights.items()), 2), "rows": rows,
            "source": impact.SOURCE}


def _report(db: Session, session: Session_, start: date | None, end: date | None) -> list[Pickup]:
    if session.role == "admin":
        raise HTTPException(403, "Your account can't do this.")
    key = Pickup.user_id if session.role == "user" else Pickup.company_id
    query = select(Pickup).where(key == session.account.id, Pickup.status == "collected").options(
        selectinload(Pickup.items), selectinload(Pickup.user), selectinload(Pickup.company))
    if start:
        query = query.where(Pickup.collected_at >= datetime(start.year, start.month, start.day, tzinfo=TZ))
    if end:
        last = end + timedelta(days=1)
        query = query.where(Pickup.collected_at < datetime(last.year, last.month, last.day, tzinfo=TZ))
    return list(db.scalars(query.order_by(Pickup.collected_at)).all())


@router.get("/reports")
def reports(start: date | None = None, end: date | None = None, session: Session_ = Depends(current_session),
            db: Session = Depends(get_db)):
    months: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    pickups = _report(db, session, start, end)
    for p in pickups:
        month = p.collected_at.astimezone(TZ).strftime("%Y-%m")
        for i in p.items:
            months[month][i.type] += i.collected_weight or 0
    return {"pickups": len(pickups), "months": [
        {"month": m, "total": round(sum(v.values()), 2), "by_material": {k: round(w, 2) for k, w in v.items()}}
        for m, v in sorted(months.items())]}


def _cell(value) -> str:
    """Stops a spreadsheet from running text that starts like a formula."""
    value = str(value)
    return "'" + value if value[:1] in ("=", "+", "-", "@", "\t", "\r") else value


@router.get("/reports.csv")
def reports_csv(start: date | None = None, end: date | None = None, session: Session_ = Depends(current_session),
                db: Session = Depends(get_db)):
    out = io.StringIO()
    writer = csv.writer(out)
    other = "Company" if session.role == "user" else "Area"
    writer.writerow(["Pickup", "Collected on", other, "Material", "Item", "Weight (kg)"])
    for p in _report(db, session, start, end):
        for i in p.items:
            writer.writerow([p.id, p.collected_at.astimezone(TZ).strftime("%Y-%m-%d %H:%M"),
                             _cell(p.company.company_name if session.role == "user" else p.area),
                             i.type, _cell(i.name), i.collected_weight])
    name = f"ecocollect-{datetime.now(timezone.utc):%Y-%m-%d}.csv"
    return Response("\ufeff" + out.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})
