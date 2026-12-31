"""Tests run on their own database, set by TEST_DB_URL. They empty it, so its name must contain "test"."""
import os
import re
from datetime import datetime, timedelta, timezone

from sqlalchemy.engine import make_url

TEST_DB_URL = os.getenv("TEST_DB_URL", "postgresql://postgres:postgres@127.0.0.1:5432/ecocollect_test")
_url = make_url(TEST_DB_URL)
if "test" not in (_url.database or "") or _url.host not in ("localhost", "127.0.0.1"):
    raise SystemExit("TEST_DB_URL must be a database on this computer with 'test' in its name. The tests empty it.")

# Set before the app loads, so a real .env can never be used by the tests.
os.environ.update(DB_URL=TEST_DB_URL, SECRET_KEY="only-for-tests-" * 4, EMAIL_MODE="memory", ENVIRONMENT="development",
                  REQUIRE_EMAIL_VERIFICATION="true", CONTACT_EMAIL="team@example.com", TRUSTED_PROXIES="0",
                  PUBLIC_URL="http://testserver", ALLOWED_ORIGINS="", SENDER_EMAIL="", APP_PASSWORD="")

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from db_main import Base, SessionLocal, engine  # noqa: E402
from functionalities import mail  # noqa: E402
from functionalities.auth import hash_password  # noqa: E402
from main import app  # noqa: E402
from models import Admin, Company  # noqa: E402

PASSWORD = "correct-horse-9"


@pytest.fixture(scope="session", autouse=True)
def schema():
    command.upgrade(Config("alembic.ini"), "head")


@pytest.fixture(autouse=True)
def clean(schema):
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as db:
        db.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    mail.outbox.clear()


def new_client() -> TestClient:
    return TestClient(app, headers={"X-Requested-With": "EcoCollect"}, raise_server_exceptions=False)


@pytest.fixture
def anon():
    return new_client()


def code_from_mail(address: str) -> str:
    for message in reversed(mail.outbox):
        if message["To"] == address:
            found = re.search(r"\b(\d{6})\b", message.get_content())
            if found:
                return found[1]
    raise AssertionError(f"no code was sent to {address}")


def ok(response, status=200):
    assert response.status_code == status, f"{response.status_code}: {response.text}"
    return response.json() if response.content else None


def login(client, email, password=PASSWORD):
    return ok(client.post("/api/login", json={"email": email, "password": password}))


def make_user(name="maya"):
    client = new_client()
    email = f"{name}@example.com"
    ok(client.post("/api/signup/user", json={"username": name, "email": email, "password": PASSWORD,
                                             "accept_terms": True}), 201)
    ok(client.post("/api/verify", json={"email": email, "code": code_from_mail(email)}))
    login(client, email)
    return client


def make_company(name="Second Life Metals", materials=("plastic", "metal", "glass"), approved=True):
    client = new_client()
    email = re.sub(r"\W", "", name).lower() + "@example.com"
    ok(client.post("/api/signup/company", json={"company_name": name, "email": email, "password": PASSWORD,
                                                "accept_terms": True}), 201)
    ok(client.post("/api/verify", json={"email": email, "code": code_from_mail(email)}))
    login(client, email)
    ok(client.put("/api/me/company", json={"company_name": name, "materials": list(materials), "areas": ["Hamra"],
                                           "phone_number": "+961 1 000 000"}))
    if approved:
        with SessionLocal() as db:
            db.query(Company).filter_by(email=email).update({"approval": "approved"})
            db.commit()
    client.company_id = ok(client.get("/api/me"))["id"]
    return client


def make_admin():
    with SessionLocal() as db:
        db.add(Admin(email="admin@example.com", password=hash_password(PASSWORD)))
        db.commit()
    client = new_client()
    login(client, "admin@example.com")
    return client


def soon(days=2) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


def add_item(client, **changes):
    item = {"type": "plastic", "name": "Water bottles", "weight": 2.5, "quantity": 30, "desc": "Rinsed"} | changes
    return ok(client.post("/api/items", json=item), 201)


def ask_pickup(client, company, *items, **changes):
    body = {"company_id": company.company_id, "item_ids": [i["id"] for i in items], "preferred_at": soon(),
            "address": "12 Test Street", "area": "Hamra", "phone": "+961 3 000 000"} | changes
    return client.post("/api/pickups", json=body)
