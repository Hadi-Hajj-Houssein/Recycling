import re

import pytest

import config
from functionalities import mail
from tests.conftest import (PASSWORD, add_item, ask_pickup, code_from_mail, login, make_admin, make_company, make_user,
                            new_client, ok)
from passlib.context import CryptContext
from db_main import SessionLocal
from models import User


def signup(client, **changes):
    return client.post("/api/signup/user", json={"username": "maya", "email": "maya@example.com",
                                                 "password": PASSWORD, "accept_terms": True} | changes)


@pytest.mark.parametrize("changes", [
    {"email": "nope"}, {"email": ""}, {"username": "  "}, {"username": "ab"}, {"password": "short"},
    {"accept_terms": False}, {"role": "admin"}, {"username": "x" * 31}])
def test_bad_signups_are_refused(anon, changes):
    answer = signup(anon, **changes)
    assert answer.status_code == 422 and isinstance(answer.json()["detail"], str)


def test_verification_is_required_and_codes_run_out(anon):
    ok(signup(anon, email="Maya@Example.com"), 201)
    answer = anon.post("/api/login", json={"email": "maya@example.com", "password": PASSWORD})
    assert answer.status_code == 403 and answer.json()["detail"]["code"] == "verify_email"
    real = code_from_mail("maya@example.com")
    wrong = "000000" if real != "000000" else "111111"
    for _ in range(5):
        assert anon.post("/api/verify", json={"email": "maya@example.com", "code": wrong}).status_code == 400
    # Five wrong tries lock the code, so even the right one stops working.
    assert anon.post("/api/verify", json={"email": "maya@example.com", "code": real}).status_code == 400
    ok(anon.post("/api/verify/resend", json={"email": "maya@example.com"}))
    ok(anon.post("/api/verify", json={"email": "MAYA@example.com", "code": code_from_mail("maya@example.com")}))
    login(anon, "MAYA@EXAMPLE.COM")


def test_one_email_one_account(anon):
    make_user()
    assert signup(anon, email="MAYA@example.com", username="other").status_code == 409
    assert signup(anon, email="b@example.com", username="MAYA").status_code == 409
    assert anon.post("/api/signup/company", json={"company_name": "Some Co", "email": "maya@example.com",
                                                  "password": PASSWORD, "accept_terms": True}).status_code == 409


def test_login_is_limited(anon):
    make_user()
    answers = [anon.post("/api/login", json={"email": "maya@example.com", "password": "wrong"}).status_code for _ in range(9)]
    assert answers == [401] * 8 + [429]
    # The right password is refused too until the wait is over.
    assert anon.post("/api/login", json={"email": "maya@example.com", "password": PASSWORD}).status_code == 429


def test_logout_ends_a_copied_session():
    user = make_user()
    copy = new_client()
    copy.cookies.set("ecocollect_session", user.cookies["ecocollect_session"])
    ok(copy.get("/api/me"))
    ok(user.post("/api/logout"))
    assert copy.get("/api/me").status_code == 401 and user.get("/api/me").status_code == 401


def test_session_cookie_is_protected(anon):
    make_user()
    header = anon.post("/api/login", json={"email": "maya@example.com", "password": PASSWORD}).headers["set-cookie"]
    assert "HttpOnly" in header and "samesite=lax" in header.lower()


def test_password_reset(anon):
    user = make_user()
    same = ok(anon.post("/api/password/forgot", json={"email": "nobody@example.com"}))
    assert ok(anon.post("/api/password/forgot", json={"email": "maya@example.com"})) == same
    token = re.search(r"#token=(\S+)", mail.outbox[-1].get_content())[1]
    ok(anon.post("/api/password/reset", json={"token": token, "password": "a-new-password-1"}))
    assert anon.post("/api/password/reset", json={"token": token, "password": "a-new-password-2"}).status_code == 400
    assert user.get("/api/me").status_code == 401
    assert anon.post("/api/login", json={"email": "maya@example.com", "password": PASSWORD}).status_code == 401
    login(anon, "maya@example.com", "a-new-password-1")


def test_old_bcrypt_password_still_works_and_is_upgraded(anon):
    with SessionLocal() as db:
        db.add(User(email="Old.User@example.com", username="old", email_verified=True, amount=0,
                    password=CryptContext(schemes=["bcrypt"]).hash(PASSWORD)))
        db.commit()
    login(anon, "old.user@example.com")
    with SessionLocal() as db:
        assert db.query(User).one().password.startswith("$argon2")
    login(anon, "old.user@example.com")


def test_change_email_and_password():
    user = make_user()
    assert user.post("/api/me/email", json={"email": "new@example.com", "password": "wrong"}).status_code == 400
    ok(user.post("/api/me/email", json={"email": "new@example.com", "password": PASSWORD}))
    assert ok(user.get("/api/me"))["email"] == "maya@example.com"
    ok(user.post("/api/me/email/confirm", json={"code": code_from_mail("new@example.com")}))
    assert ok(user.get("/api/me"))["email"] == "new@example.com"
    ok(user.post("/api/me/password", json={"current_password": PASSWORD, "new_password": "another-one-22"}))
    ok(user.get("/api/me"))
    login(new_client(), "new@example.com", "another-one-22")


def test_delete_account_removes_personal_data():
    company, user = make_company(), make_user()
    ok(user.put("/api/me/user", json={"username": "maya", "first_name": "Maya", "phone_number": "+961 3 111 111"}))
    item = add_item(user, name="Private note")
    pid = ok(ask_pickup(user, company, item), 201)["id"]
    assert user.post("/api/me/delete", json={"password": "wrong"}).status_code == 400
    ok(user.post("/api/me/delete", json={"password": PASSWORD}))
    assert user.get("/api/me").status_code == 401
    assert new_client().post("/api/login", json={"email": "maya@example.com", "password": PASSWORD}).status_code == 401
    left = ok(company.get("/api/pickups"))[0]
    assert left["id"] == pid and left["status"] == "cancelled"
    text = str(left)
    assert not any(secret in text for secret in ("Maya", "maya", "Private note", "Test Street", "+961 3"))
    make_user()  # the email is free again


def test_delete_company_gives_items_back():
    company, user = make_company(), make_user()
    ok(ask_pickup(user, company, add_item(user)), 201)
    ok(company.post("/api/me/delete", json={"password": PASSWORD}))
    assert ok(user.get("/api/items"))[0]["status"] == "pending"
    assert ok(user.get("/api/companies")) == []
    assert ok(user.get("/api/pickups"))[0]["status"] == "cancelled"


def test_suspended_user_is_locked_out():
    user, admin = make_user(), make_admin()
    uid = ok(admin.get("/api/admin/users?q=may"))[0]["id"]
    ok(admin.post(f"/api/admin/users/{uid}/active", json={"is_active": False}))
    assert user.get("/api/me").status_code == 401
    assert new_client().post("/api/login", json={"email": "maya@example.com", "password": PASSWORD}).status_code == 403


def test_production_needs_a_real_key(tmp_path):
    import os
    import subprocess
    import sys
    env = os.environ | {"ENVIRONMENT": "production", "SECRET_KEY": "short"}
    run = subprocess.run([sys.executable, "-c", "import config"], env=env, capture_output=True, text=True,
                         cwd=os.path.dirname(config.__file__))
    assert run.returncode != 0 and "SECRET_KEY" in run.stderr
