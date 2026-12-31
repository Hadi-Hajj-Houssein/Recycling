"""Contact form, page counts and browser error reports."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from pydantic import Field
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

import config
from db_main import get_db
from functionalities import limits, mail
from functionalities.monitoring import record_error
from functionalities.schemas import Body, Email, text
from models import ContactMessage, PageView

router = APIRouter(prefix="/api", tags=["support"])


class Contact(Body):
    name: text(1, 120)
    email: Email
    topic: Literal["question", "problem", "report", "privacy", "company"]
    message: text(10, 3000)


@router.post("/contact", status_code=201)
def contact(body: Contact, request: Request, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    limits.hit(db, 5, 60, "contact", limits.client_ip(request))
    db.add(ContactMessage(**body.model_dump()))
    db.commit()
    if config.CONTACT_EMAIL:
        tasks.add_task(mail.send, config.CONTACT_EMAIL, f"EcoCollect contact form: {body.topic}",
                       f"From {body.name} <{body.email}>\n\n{body.message}")
    return {"message": "Thank you. We received your message."}


class View(Body):
    path: str = Field(max_length=120, pattern=r"^/[A-Za-z0-9_\-]*(\.html)?$")


@router.post("/view", status_code=204)
def view(body: View, request: Request, db: Session = Depends(get_db)):
    if body.path not in request.app.state.pages:
        return
    limits.hit(db, 300, 60, "view", limits.client_ip(request))
    row = insert(PageView).values(day=datetime.now(timezone.utc).date(), path=body.path, views=1)
    db.execute(row.on_conflict_do_update(index_elements=["day", "path"], set_={"views": PageView.views + 1}))
    db.commit()


class BrowserError(Body):
    path: str = Field(max_length=200)
    message: text(1, 500)


@router.post("/errors", status_code=204)
def browser_error(body: BrowserError, request: Request, db: Session = Depends(get_db)):
    limits.hit(db, 20, 60, "error", limits.client_ip(request))
    record_error("browser", body.path, body.message)
