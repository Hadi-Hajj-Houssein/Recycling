from fastapi import BackgroundTasks
from sqlalchemy.orm import Session

from config import PUBLIC_URL
from functionalities import mail
from models import Notification


def notify(db: Session, tasks: BackgroundTasks, account, title: str, body: str, link: str) -> None:
    """Adds an in-app notification, and an email unless the account turned emails off."""
    kind = {"users": "user_id", "companies": "company_id"}[account.__tablename__]
    db.add(Notification(**{kind: account.id}, title=title, body=body, link=link))
    if account.email_updates and account.is_active:
        tasks.add_task(mail.send, account.email, title, f"{body}\n\nOpen it: {PUBLIC_URL}/{link}")
