"""A user's own recyclables."""
from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from db_main import get_db
from functionalities.auth import Session_, current_session, current_user
from functionalities.photos import read_photo
from functionalities.schemas import Body, Condition, Material, text
from models import ItemPhoto, Recyclable_Item, User

router = APIRouter(prefix="/api/items", tags=["items"])


class ItemIn(Body):
    type: Material
    name: text(1, 120)
    desc: text(0, 500) = ""
    quantity: int | None = Field(default=None, ge=1, le=10000)
    weight: float = Field(gt=0, le=1000, allow_inf_nan=False)
    condition: Condition = "clean"


def item_out(item: Recyclable_Item, has_photo: bool) -> dict:
    return {"id": item.id, "type": item.type, "name": item.name, "desc": item.desc or "", "quantity": item.quantity,
            "weight": item.weight, "collected_weight": item.collected_weight, "condition": item.condition,
            "status": item.status, "date": item.date.isoformat() + "Z" if item.date else None,
            "pickup_id": item.pickup_id, "photo": f"/api/items/{item.id}/photo" if has_photo else None}


def photo_ids(db: Session, ids: list[int]) -> set[int]:
    return set(db.scalars(select(ItemPhoto.item_id).where(ItemPhoto.item_id.in_(ids)))) if ids else set()


def _editable(db: Session, item_id: int, user: User) -> Recyclable_Item:
    item = db.scalars(select(Recyclable_Item).where(Recyclable_Item.id == item_id,
                                                    Recyclable_Item.user_id == user.id).with_for_update()).first()
    if not item:
        raise HTTPException(404, "We couldn't find that item.")
    if item.pickup_id or item.status == "collected":
        raise HTTPException(409, "This item is part of a pickup, so it can't be changed. Cancel the pickup first.")
    return item


@router.get("")
def list_items(user: User = Depends(current_user), db: Session = Depends(get_db)):
    items = db.scalars(select(Recyclable_Item).where(Recyclable_Item.user_id == user.id)
                       .order_by(Recyclable_Item.id.desc())).all()
    photos = photo_ids(db, [i.id for i in items])
    return [item_out(i, i.id in photos) for i in items]


@router.post("", status_code=201)
def create_item(body: ItemIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    item = Recyclable_Item(user_id=user.id, status="pending", **body.model_dump())
    db.add(item)
    db.commit()
    return item_out(item, False)


@router.put("/{item_id}")
def update_item(item_id: int, body: ItemIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    item = _editable(db, item_id, user)
    for key, value in body.model_dump().items():
        setattr(item, key, value)
    db.commit()
    return item_out(item, bool(photo_ids(db, [item.id])))


@router.delete("/{item_id}", status_code=204)
def delete_item(item_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(_editable(db, item_id, user))
    db.commit()


@router.put("/{item_id}/photo")
def set_photo(item_id: int, photo: UploadFile, user: User = Depends(current_user), db: Session = Depends(get_db)):
    data = read_photo(photo)
    item = _editable(db, item_id, user)
    db.merge(ItemPhoto(item_id=item.id, data=data, content_type="image/webp"))
    db.commit()
    return {"photo": f"/api/items/{item.id}/photo"}


@router.delete("/{item_id}/photo", status_code=204)
def remove_photo(item_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    item = _editable(db, item_id, user)
    row = db.get(ItemPhoto, item.id)
    if row:
        db.delete(row)
        db.commit()


@router.get("/{item_id}/photo")
def get_photo(item_id: int, session: Session_ = Depends(current_session), db: Session = Depends(get_db)):
    """Visible to the owner, and to the company handling the pickup."""
    item = db.get(Recyclable_Item, item_id)
    allowed = item and ((session.role == "user" and item.user_id == session.account.id)
                        or (session.role == "company" and item.company_id == session.account.id and item.pickup_id))
    row = db.get(ItemPhoto, item_id) if allowed else None
    if not row:
        raise HTTPException(404, "No photo.")
    return Response(row.data, media_type=row.content_type, headers={"Cache-Control": "private, max-age=300"})
