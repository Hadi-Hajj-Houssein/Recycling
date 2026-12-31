from sqlalchemy import JSON, Boolean, Column, DateTime, Integer, String, Text, false, func, true
from sqlalchemy.orm import relationship

from db_main import Base


class Company(Base):
    __tablename__ = 'companies'
    id = Column(Integer, primary_key=True)
    company_name = Column(String(450), nullable=False)
    email = Column(String(300), unique=True, nullable=False)
    password = Column(String(256), nullable=False)
    phone_number = Column(String(20), nullable=True)
    address = Column(String(255), nullable=True)
    description = Column(Text, nullable=True)
    areas = Column(JSON, nullable=False, server_default="[]", default=list)
    materials = Column(JSON, nullable=False, server_default="[]", default=list)
    opening_hours = Column(JSON, nullable=False, server_default="{}", default=dict)
    # pending -> approved / rejected; approved -> suspended
    approval = Column(String(20), nullable=False, server_default="pending", default="pending")
    email_verified = Column(Boolean, nullable=False, server_default=false(), default=False)
    is_active = Column(Boolean, nullable=False, server_default=true(), default=True)
    email_updates = Column(Boolean, nullable=False, server_default=true(), default=True)
    token_version = Column(Integer, nullable=False, server_default="0", default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    assigned_items = relationship("Recyclable_Item", back_populates="company")
    requests = relationship("Request", back_populates="company")
