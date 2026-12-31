"""Input rules shared by the routers. Everything is checked here, on the server."""
import re
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, EmailStr, Field

from functionalities.impact import MATERIALS

Material = Literal["plastic", "paper", "glass", "metal", "electronics", "organic"]
Condition = Literal["clean", "slightly_dirty", "dirty"]
DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


def _clean(value):
    """Trim text and remove control characters (new lines stay)."""
    if isinstance(value, str):
        return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", value).strip()
    return value


def _lower(value: str) -> str:
    return value.lower()


def _phone(value: str) -> str:
    if value and not re.fullmatch(r"\+?[0-9 ()\-]{6,20}", value):
        raise ValueError("Enter a valid phone number")
    return value


def _future(value: datetime) -> datetime:
    if value.tzinfo is None:
        raise ValueError("The date needs a time zone")
    now = datetime.now(timezone.utc)
    if value < now + timedelta(minutes=30):
        raise ValueError("Choose a time in the future")
    if value > now + timedelta(days=180):
        raise ValueError("Choose a date within the next 6 months")
    return value


def text(minimum: int, maximum: int):
    return Annotated[str, BeforeValidator(_clean), Field(min_length=minimum, max_length=maximum)]


Email = Annotated[EmailStr, BeforeValidator(_clean), AfterValidator(_lower), Field(max_length=300)]
Password = Annotated[str, Field(min_length=8, max_length=128)]
Phone = Annotated[str, BeforeValidator(_clean), AfterValidator(_phone), Field(max_length=20)]
FutureTime = Annotated[datetime, AfterValidator(_future)]
Code = Annotated[str, BeforeValidator(_clean), Field(pattern=r"^\d{6}$")]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid")


__all__ = ["MATERIALS", "Material", "Condition", "DAYS", "Email", "Password", "Phone", "FutureTime", "Code", "Body", "text"]
