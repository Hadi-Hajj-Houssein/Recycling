from sqlalchemy import Column, DateTime, Integer, String, func

from db_main import Base


class Admin(Base):
    """Created only from the command line: python -m scripts.create_admin"""
    __tablename__ = 'admins'
    id = Column(Integer, primary_key=True)
    email = Column(String(300), unique=True, nullable=False)
    password = Column(String(256), nullable=False)
    token_version = Column(Integer, nullable=False, server_default="0", default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class EmailToken(Base):
    __tablename__ = 'email_tokens'
    id = Column(Integer, primary_key=True)
    role = Column(String(10), nullable=False)
    account_id = Column(Integer, nullable=False, index=True)
    purpose = Column(String(20), nullable=False)  # verify, reset, change_email
    code_hash = Column(String(64), nullable=False, index=True)
    new_email = Column(String(300), nullable=True)
    attempts = Column(Integer, nullable=False, server_default="0", default=0)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class LoginAttempt(Base):
    """Rows older than a day are removed. Keys are hashed, so no IP or email is stored."""
    __tablename__ = 'login_attempts'
    id = Column(Integer, primary_key=True)
    key = Column(String(64), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
