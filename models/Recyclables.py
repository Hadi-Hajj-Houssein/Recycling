from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, LargeBinary, String
from sqlalchemy.orm import relationship

from db_main import Base


class Recyclable_Item(Base):
    __tablename__ = 'recyclable_items'
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    company_id = Column(Integer, ForeignKey('companies.id'), nullable=True)
    pickup_id = Column(Integer, ForeignKey('pickups.id'), nullable=True, index=True)
    type = Column(String, nullable=False)
    name = Column(String, nullable=False)
    desc = Column(String, default='')
    quantity = Column(Integer, nullable=True)
    weight = Column(Float, default=0.0)
    collected_weight = Column(Float, nullable=True)
    condition = Column(String, default='clean')
    # pending (logged, not requested yet), requested, accepted, scheduled, collected
    status = Column(String, default='pending')
    date = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None))
    scheduled_date = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="recyclable_items")
    company = relationship("Company", back_populates="assigned_items")
    pickup = relationship("Pickup", back_populates="items")
    photo = relationship("ItemPhoto", back_populates="item", uselist=False, cascade="all, delete-orphan")


class ItemPhoto(Base):
    """Kept in the database because the host's disk is wiped on every deploy."""
    __tablename__ = 'item_photos'
    item_id = Column(Integer, ForeignKey('recyclable_items.id', ondelete="CASCADE"), primary_key=True)
    data = Column(LargeBinary, nullable=False)
    content_type = Column(String(40), nullable=False)
    item = relationship("Recyclable_Item", back_populates="photo")
