import pytest
from jose import jwt

from tests.conftest import PASSWORD, add_item, ask_pickup, make_admin, make_company, make_user, new_client, ok, soon
from main import app


def every_route():
    for route in app.routes:
        for method in getattr(route, "methods", None) or ():
            if route.path.startswith("/api/") and method != "HEAD":
                yield method, route.path


OPEN = {"/api/signup/user", "/api/signup/company", "/api/verify", "/api/verify/resend", "/api/login",
        "/api/password/forgot", "/api/password/reset", "/api/public/stats", "/api/session", "/api/contact", "/api/view", "/api/errors"}


def test_everything_else_needs_a_login(anon):
    checked = 0
    for method, path in every_route():
        if path in OPEN:
            continue
        url = path
        for name in ("item_id", "pickup_id", "company_id", "user_id", "message_id"):
            url = url.replace("{" + name + "}", "1")
        assert anon.request(method, url).status_code == 401, f"{method} {path}"
        checked += 1
    assert checked > 35


def test_admin_pages_are_closed_to_others():
    for client in (make_user(), make_company()):
        for method, path in every_route():
            if path.startswith("/api/admin"):
                url = path.replace("{company_id}", "1").replace("{user_id}", "1").replace("{message_id}", "1")
                assert client.request(method, url, json={}).status_code == 403, path


def test_nobody_touches_other_peoples_things():
    company, rival = make_company(), make_company("Rival Co")
    user, thief = make_user(), make_user("omar")
    item = add_item(user)
    body = {"type": "metal", "name": "mine", "weight": 1}
    assert thief.put(f"/api/items/{item['id']}", json=body).status_code == 404
    assert thief.delete(f"/api/items/{item['id']}").status_code == 404
    assert ask_pickup(thief, company, item).status_code == 404
    assert ok(thief.get("/api/items")) == []
    pid = ok(ask_pickup(user, company, item), 201)["id"]
    for client in (rival, thief):
        assert ok(client.get("/api/pickups")) == []
        assert client.post(f"/api/pickups/{pid}/cancel", json={"reason": "because"}).status_code == 404
        assert client.post(f"/api/pickups/{pid}/reschedule", json={"at": soon()}).status_code == 404
    assert rival.post(f"/api/pickups/{pid}/accept", json={}).status_code == 404
    assert rival.post(f"/api/pickups/{pid}/decline", json={"reason": "because"}).status_code == 404
    # A user can't act as the company on their own pickup.
    for action, data in (("accept", {}), ("decline", {"reason": "because"}), ("collect", {"weights": {item["id"]: 5}})):
        assert user.post(f"/api/pickups/{pid}/{action}", json=data).status_code == 403


def test_unapproved_company_cannot_work():
    company, user = make_company(approved=False), make_user()
    assert ask_pickup(user, company, add_item(user)).status_code == 404
    assert company.post("/api/pickups/1/accept", json={}).status_code == 403


def test_forged_login_is_refused(anon):
    make_user()
    for key in ("hadi", "secret", "supersecretkey", ""):
        anon.cookies.set("ecocollect_session", jwt.encode({"sub": "1", "role": "admin", "ver": 0, "exp": 9999999999}, key or "x"))
        assert anon.get("/api/me").status_code == 401


def test_requests_from_other_sites_are_blocked():
    user = make_user()
    item = {"type": "plastic", "name": "x", "weight": 1}
    assert user.post("/api/items", json=item, headers={"Origin": "https://evil.example"}).status_code == 403
    assert user.post("/api/items", json=item, headers={"X-Requested-With": ""}).status_code == 403
    assert user.post("/api/items", json=item, headers={"Origin": "http://testserver"}).status_code == 201


@pytest.mark.parametrize("changes", [
    {"weight": -1}, {"weight": 0}, {"weight": 1e9}, {"weight": "NaN"}, {"name": "  "}, {"type": "uranium"},
    {"quantity": 0}, {"quantity": 1.5}, {"desc": "x" * 501}, {"status": "collected"}, {"user_id": 2}])
def test_bad_items_are_refused(changes):
    user = make_user()
    assert user.post("/api/items", json={"type": "plastic", "name": "x", "weight": 1} | changes).status_code == 422


def test_bad_pickups_are_refused():
    company, user = make_company(), make_user()
    item, paper = add_item(user), add_item(user, type="paper")
    assert ask_pickup(user, company, item, preferred_at="2020-01-01T10:00:00Z").status_code == 422
    assert ask_pickup(user, company, item, preferred_at="2099-01-01T10:00:00Z").status_code == 422
    assert ask_pickup(user, company, item, phone="").status_code == 422
    assert ask_pickup(user, company, item, address="").status_code == 422
    assert "doesn't accept paper" in ask_pickup(user, company, item, paper).json()["detail"]
    pid = ok(ask_pickup(user, company, item), 201)["id"]
    assert ask_pickup(user, company, item).status_code == 409
    ok(company.post(f"/api/pickups/{pid}/accept", json={}))
    for weights in ({}, {str(item["id"]): -1}, {str(item["id"]): 0}, {str(item["id"]): 5000}, {str(paper["id"]): 1}):
        assert company.post(f"/api/pickups/{pid}/collect", json={"weights": weights}).status_code == 422
    assert user.delete(f"/api/items/{item['id']}").status_code == 409


def test_bad_photos_are_refused():
    user = make_user()
    item = add_item(user)
    for data in (b"", b"<svg onload=alert(1)>", b"GIF89a" + b"0" * 50):
        assert user.put(f"/api/items/{item['id']}/photo", files={"photo": ("a.jpg", data, "image/jpeg")}).status_code == 422
    assert user.put(f"/api/items/{item['id']}/photo", files={"photo": ("a.jpg", b"0" * (6 * 1024 * 1024 + 5), "image/jpeg")}).status_code == 413


def test_sql_in_text_is_only_text():
    user, admin = make_user(), make_admin()
    nasty = "'; DROP TABLE users; --"
    assert add_item(user, name=nasty)["name"] == nasty
    assert ok(admin.get("/api/admin/users", params={"q": nasty})) == []
    assert len(ok(admin.get("/api/admin/users", params={"q": "%"}))) == 0
    assert len(ok(admin.get("/api/admin/users"))) == 1


def test_csv_cannot_run_formulas():
    company, user = make_company(), make_user()
    item = add_item(user, name="=HYPERLINK(1)")
    pid = ok(ask_pickup(user, company, item), 201)["id"]
    ok(company.post(f"/api/pickups/{pid}/accept", json={}))
    ok(company.post(f"/api/pickups/{pid}/collect", json={"weights": {str(item["id"]): 1}}))
    assert ",'=HYPERLINK(1)," in company.get("/api/reports.csv").text


def test_security_headers(anon):
    headers = anon.get("/api/public/stats").headers
    assert "script-src 'self';" in headers["content-security-policy"]
    assert headers["x-content-type-options"] == "nosniff" and headers["cache-control"] == "no-store"


def test_contact_views_and_errors_reach_the_admin(anon):
    admin = make_admin()
    ok(anon.post("/api/contact", json={"name": "Rana", "email": "r@example.com", "topic": "question",
                                       "message": "How do I start with this?"}), 201)
    for _ in range(2):
        assert anon.post("/api/view", json={"path": "/login.html"}).status_code == 204
        assert anon.post("/api/errors", json={"path": "/login.html", "message": "x is not defined"}).status_code == 204
    assert anon.post("/api/view", json={"path": "/made-up.html"}).status_code == 204
    seen = ok(admin.get("/api/admin/overview"))
    assert seen["messages"] == 1 and seen["views"] == [{"path": "/login.html", "views": 2}]
    assert seen["errors"][0]["count"] == 2
    mid = ok(admin.get("/api/admin/messages"))[0]["id"]
    ok(admin.post(f"/api/admin/messages/{mid}", json={"resolved": True}))
    assert ok(admin.get("/api/admin/overview"))["messages"] == 0


def test_pages_and_old_addresses(anon):
    home = anon.get("/")
    assert home.status_code == 200 and "http://testserver/assets/img/social.png" in home.text and "__SITE__" not in home.text
    assert anon.get("/", headers={"If-None-Match": home.headers["etag"]}).status_code == 304
    assert "http://testserver/help.html" in anon.get("/sitemap.xml").text and "Sitemap: http" in anon.get("/robots.txt").text
    missing = anon.get("/nothing-here")
    assert missing.status_code == 404 and "thrown away" in missing.text
    assert anon.get("/api/nothing").json() == {"detail": "Not Found"}
    for old, new in (("/help&faq.html", "/help.html"), ("/comingsoon.html", "/"), ("/index.html", "/")):
        moved = anon.get(old, follow_redirects=False)
        assert moved.status_code == 301 and moved.headers["location"] == new
    for sneaky in ("/..%2fconfig.py", "/%2e%2e/.env", "/assets/..%2f..%2fconfig.py"):
        assert anon.get(sneaky).status_code == 404


def test_every_page_link_leads_somewhere(anon):
    """Every address written in a page or script must exist, with the same capital letters."""
    import re
    from pathlib import Path
    front, names = Path("frontend"), {p.relative_to("frontend").as_posix() for p in Path("frontend").rglob("*") if p.is_file()}
    checked = 0
    for file in [*front.glob("*.html"), *front.rglob("*.js"), *front.rglob("*.css")]:
        for link in re.findall(r"""["'(`]/([\w./-]+\.(?:html|js|css|svg|png|webp|woff2|xml))""", file.read_text(encoding="utf-8")):
            assert link in names or link == "index.html", f"{file}: /{link}"
            checked += 1
    assert checked > 300


def test_a_crash_shows_a_calm_page_and_is_recorded(anon, monkeypatch):
    import main
    admin = make_admin()
    monkeypatch.setattr(main, "SessionLocal", lambda: 1 / 0)
    broken = anon.get("/healthz")
    assert broken.status_code == 500 and "Something broke on our side" in broken.text and "ZeroDivision" not in broken.text
    monkeypatch.undo()
    assert ok(admin.get("/api/admin/overview"))["errors"][0]["message"] == "ZeroDivisionError"


def test_brevo_email(monkeypatch):
    import httpx
    import config
    from functionalities import mail
    sent = []

    def fake(url, **kw):
        sent.append((url, kw))
        return httpx.Response(status[0], request=httpx.Request("POST", url))
    status = [201]
    monkeypatch.setattr(httpx, "post", fake)
    for name, value in (("EMAIL_MODE", "brevo"), ("SENDER_EMAIL", "from@example.com"), ("BREVO_API_KEY", "")):
        monkeypatch.setattr(config, name, value)
    assert mail.send("to@example.com", "Hi", "Text") is False and not sent  # no key, nothing sent
    monkeypatch.setattr(config, "BREVO_API_KEY", "test-key")
    assert mail.send("to@example.com", "Hi", "Text") is True
    assert sent[0][1]["headers"]["api-key"] == "test-key" and sent[0][1]["json"]["to"] == [{"email": "to@example.com"}]
    status[0] = 401
    assert mail.send("to@example.com", "Hi", "Text") is False
