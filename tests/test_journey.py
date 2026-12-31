"""The main journey: sign up, log an item, ask for a pickup, company accepts, collects, points arrive."""
import io

from PIL import Image

from functionalities import mail
from tests.conftest import add_item, ask_pickup, make_admin, make_company, make_user, ok, soon


def test_whole_journey():
    company, user, admin = make_company(approved=False), make_user(), make_admin()

    # A new company can't be chosen until an admin approves it.
    assert ok(user.get("/api/companies")) == []
    waiting = ok(admin.get("/api/admin/companies"))[0]
    assert waiting["approval"] == "pending"
    ok(admin.post(f"/api/admin/companies/{waiting['id']}/approval", json={"approval": "approved"}))
    assert [c["name"] for c in ok(user.get("/api/companies"))] == ["Second Life Metals"]

    bottles, cans = add_item(user), add_item(user, type="metal", name="Cans", weight=1)
    picture = io.BytesIO()
    Image.new("RGB", (2000, 1000), "red").save(picture, "JPEG")
    ok(user.put(f"/api/items/{bottles['id']}/photo", files={"photo": ("a.jpg", picture.getvalue(), "image/jpeg")}))

    pickup = ok(ask_pickup(user, company, bottles, cans), 201)
    assert pickup["status"] == "requested" and pickup["weight"] == 3.5
    assert ok(user.get("/api/points"))["total"] == 0

    # Before accepting, the company sees the area but not the address or phone.
    seen = ok(company.get("/api/pickups"))[0]
    assert (seen["area"], seen["address"], seen["phone"]) == ("Hamra", "", "")
    photo = company.get(f"/api/items/{bottles['id']}/photo")
    assert photo.status_code == 200 and Image.open(io.BytesIO(photo.content)).size == (1280, 640)

    accepted = ok(company.post(f"/api/pickups/{pickup['id']}/accept", json={}))
    assert accepted["status"] == "accepted" and accepted["address"] == "12 Test Street"
    assert ok(company.post(f"/api/pickups/{pickup['id']}/reschedule", json={"at": soon(3)}))["status"] == "scheduled"
    assert ok(user.get("/api/points"))["total"] == 0

    weights = {str(bottles["id"]): 2.0, str(cans["id"]): 1.2}
    ok(company.post(f"/api/pickups/{pickup['id']}/collect", json={"weights": weights}))
    # The same pickup can't be collected, or give points, twice.
    assert company.post(f"/api/pickups/{pickup['id']}/collect", json={"weights": weights}).status_code == 409

    points = ok(user.get("/api/points"))
    assert points["total"] == 32 and len(points["entries"]) == 1
    done = ok(user.get("/api/pickups"))[0]
    assert done["status"] == "collected" and done["points"] == 32
    assert [e["status"] for e in done["events"]] == ["requested", "accepted", "scheduled", "collected"]

    impact = ok(user.get("/api/impact"))
    assert impact["total_kg"] == 3.2
    assert impact["co2e_kg"] == round(2.0 * 0.93 / 0.90718474 + 1.2 * 4.39 / 0.90718474, 2)
    assert ok(user.get("/api/leaderboard"))["you"]["points"] == 32
    assert ok(user.get("/api/public/stats")) == {"collected_kg": 3.2, "pickups": 1, "companies": 1}

    bell = ok(user.get("/api/notifications"))
    assert bell["unread"] == 3 and bell["items"][0]["title"].startswith("Collected")
    assert ok(user.post("/api/notifications/read"))["unread"] == 0
    assert "Your pickup was accepted" in [m["Subject"] for m in mail.outbox if m["To"] == "maya@example.com"]

    for client in (user, company):
        report = ok(client.get("/api/reports"))
        assert report["pickups"] == 1 and report["months"][0]["total"] == 3.2
        rows = client.get("/api/reports.csv").text.strip().splitlines()
        assert len(rows) == 3 and "Water bottles" in rows[1]
        assert ok(client.get("/api/dashboard"))["collected_kg"] == 3.2


def test_decline_returns_items_and_keeps_the_record():
    company, user = make_company(), make_user()
    item = add_item(user)
    pickup = ok(ask_pickup(user, company, item), 201)
    assert company.post(f"/api/pickups/{pickup['id']}/decline", json={"reason": ""}).status_code == 422
    ok(company.post(f"/api/pickups/{pickup['id']}/decline", json={"reason": "Our truck is full"}))
    seen = ok(user.get("/api/pickups"))[0]
    assert seen["status"] == "declined" and seen["reason"] == "Our truck is full" and seen["weight"] == 2.5
    assert ok(user.get("/api/items"))[0]["status"] == "pending"
    ok(ask_pickup(user, make_company("Other Co"), item), 201)


def test_reschedule_and_cancel():
    company, user = make_company(), make_user()
    item = add_item(user)
    pid = ok(ask_pickup(user, company, item), 201)["id"]
    assert ok(company.post(f"/api/pickups/{pid}/accept", json={"at": soon()}))["status"] == "scheduled"
    # A time the user changes has to be confirmed again.
    moved = ok(user.post(f"/api/pickups/{pid}/reschedule", json={"at": soon(5)}))
    assert moved["status"] == "requested" and moved["scheduled_at"] is None
    assert ok(user.post(f"/api/pickups/{pid}/cancel", json={"reason": "Going away"}))["status"] == "cancelled"
    assert company.post(f"/api/pickups/{pid}/accept", json={}).status_code == 409
    assert user.delete(f"/api/items/{item['id']}").status_code == 204


def test_leaderboard_opt_out():
    company, user, other = make_company(), make_user(), make_user("omar")
    item = add_item(user)
    pid = ok(ask_pickup(user, company, item), 201)["id"]
    ok(company.post(f"/api/pickups/{pid}/accept", json={}))
    ok(company.post(f"/api/pickups/{pid}/collect", json={"weights": {str(item["id"]): 2}}))
    assert ok(other.get("/api/leaderboard?period=month"))["top"][0]["name"] == "maya"
    ok(user.put("/api/me/preferences", json={"email_updates": False, "on_leaderboard": False}))
    assert ok(other.get("/api/leaderboard"))["top"] == []
