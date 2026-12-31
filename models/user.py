from sqlalchemy import Boolean, Column, DateTime, Float, Integer, String, func, true, false
from sqlalchemy.orm import relationship

from db_main import Base


class User(Base):
    __tablename__ = 'users'
    id = Column(Integer, primary_key=True)
    email = Column(String(300), unique=True, nullable=False)
    password = Column(String(256), nullable=False)
    username = Column(String(450), nullable=False)
    first_name = Column(String(450), nullable=True)
    last_name = Column(String(450), nullable=True)
    phone_number = Column(String(20), nullable=True)
    amount = Column(Float, nullable=False, default=0.0)
    location = Column(String(255), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    area = Column(String(120), nullable=True)
    email_verified = Column(Boolean, nullable=False, server_default=false(), default=False)
    is_active = Column(Boolean, nullable=False, server_default=true(), default=True)
    on_leaderboard = Column(Boolean, nullable=False, server_default=true(), default=True)
    email_updates = Column(Boolean, nullable=False, server_default=true(), default=True)
    token_version = Column(Integer, nullable=False, server_default="0", default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    recyclables = relationship("Recyclables", back_populates="user", uselist=False)
    recyclable_items = relationship("Recyclable_Item", back_populates="user")
    total_recycled = relationship("UserTotalRecycled", back_populates="user", uselist=False)
