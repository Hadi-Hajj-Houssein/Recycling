"""Keeps a list of errors for the admin page. Repeats are counted, not duplicated."""
import logging
from datetime import datetime, timezone

from sqlalchemy import select

from db_main import SessionLocal
from models import ErrorEvent

log = logging.getLogger("ecocollect")


def record_error(source: str, path: str, message: str) -> None:
    try:
        with SessionLocal() as db:
            row = db.scalars(select(ErrorEvent).where(ErrorEvent.source == source, ErrorEvent.path == path[:200],
                                                      ErrorEvent.message == message[:1000])).first()
            if row:
                row.count += 1
                row.last_seen = datetime.now(timezone.utc)
            else:
                db.add(ErrorEvent(source=source, path=path[:200], message=message[:1000]))
            db.commit()
    except Exception:
        log.exception("Could not save an error report")
