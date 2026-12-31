from sqlalchemy import JSON, Column, DateTime, Float, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import relationship

from db_main import Base

# requested -> accepted -> scheduled -> collected
#          \-> declined        (any open state) -> cancelled
OPEN_STATUSES = ("requested", "accepted", "scheduled")


class Pickup(Base):
    __tablename__ = 'pickups'
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=False, index=True)
    company_id = Column(Integer, ForeignKey('companies.id'), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="requested", index=True)
    preferred_at = Column(DateTime(timezone=True), nullable=True)
    scheduled_at = Column(DateTime(timezone=True), nullable=True)
    collected_at = Column(DateTime(timezone=True), nullable=True)
    address = Column(String(255), nullable=False, default="")
    area = Column(String(120), nullable=False, default="")
    phone = Column(String(20), nullable=True)
    notes = Column(Text, nullable=True)
    reason = Column(Text, nullable=True)
    # What was in a declined or cancelled pickup, whose items went back to the user's list.
    released_items = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User")
    company = relationship("Company")
    items = relationship("Recyclable_Item", back_populates="pickup", order_by="Recyclable_Item.id")
    events = relationship("PickupEvent", order_by="PickupEvent.id", cascade="all, delete-orphan")


class PickupEvent(Base):
    __tablename__ = 'pickup_events'
    id = Column(Integer, primary_key=True)
    pickup_id = Column(Integer, ForeignKey('pickups.id', ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(20), nullable=False)
    actor = Column(String(10), nullable=False)
    note = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class PointEntry(Base):
    __tablename__ = 'point_entries'
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=False, index=True)
    # One award per pickup, enforced by the database.
    pickup_id = Column(Integer, ForeignKey('pickups.id'), nullable=False, unique=True)
    points = Column(Integer, nullable=False)
    weight = Column(Float, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
