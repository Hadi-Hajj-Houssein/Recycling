from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, String, Text, false, func

from db_main import Base


class Notification(Base):
    __tablename__ = 'notifications'
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id', ondelete="CASCADE"), nullable=True, index=True)
    company_id = Column(Integer, ForeignKey('companies.id', ondelete="CASCADE"), nullable=True, index=True)
    title = Column(String(160), nullable=False)
    body = Column(Text, nullable=False, default="")
    link = Column(String(200), nullable=False, default="")
    read = Column(Boolean, nullable=False, server_default=false(), default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class ContactMessage(Base):
    __tablename__ = 'contact_messages'
    id = Column(Integer, primary_key=True)
    name = Column(String(120), nullable=False)
    email = Column(String(300), nullable=False)
    topic = Column(String(40), nullable=False)
    message = Column(Text, nullable=False)
    resolved = Column(Boolean, nullable=False, server_default=false(), default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class ErrorEvent(Base):
    __tablename__ = 'error_events'
    id = Column(Integer, primary_key=True)
    source = Column(String(10), nullable=False)  # server or browser
    path = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    count = Column(Integer, nullable=False, server_default="1", default=1)
    last_seen = Column(DateTime(timezone=True), server_default=func.now())


class PageView(Base):
    """Daily totals only: no cookies, IP addresses or visitor ids."""
    __tablename__ = 'page_views'
    day = Column(Date, primary_key=True)
    path = Column(String(120), primary_key=True)
    views = Column(Integer, nullable=False, server_default="0", default=0)
