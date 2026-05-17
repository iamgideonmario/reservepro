"""
ReservePro backend integration tests.
Covers auth, business, services, marketplace, bookings, plan, stats and mock emails.
"""
import os
import uuid
import pytest
import requests
from datetime import datetime, timedelta

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://reserve-pro-27.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@reservepro.com"
ADMIN_PASSWORD = "admin123456"
DEMO_SLUG = "acme-salon-spa"


# ---- helpers ----
def auth_headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def next_weekday(weekday: int) -> str:
    """Return YYYY-MM-DD for the next occurrence of given weekday (0=Mon)."""
    today = datetime.utcnow().date()
    days_ahead = (weekday - today.weekday()) % 7
    if days_ahead == 0:
        days_ahead = 7
    return (today + timedelta(days=days_ahead)).isoformat()


# ---------------- Auth ----------------
class TestAuth:
    def test_admin_login(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200, r.text
        data = r.json()
        assert "token" in data and data["user"]["email"] == ADMIN_EMAIL
        assert data["user"]["plan"] == "paid"
        pytest.admin_token = data["token"]

    def test_me_with_bearer(self):
        token = getattr(pytest, "admin_token", None)
        assert token
        r = requests.get(f"{API}/auth/me", headers=auth_headers(token))
        assert r.status_code == 200
        assert r.json()["email"] == ADMIN_EMAIL

    def test_register_new_owner(self):
        unique = f"test_owner_{uuid.uuid4().hex[:8]}@example.com"
        r = requests.post(f"{API}/auth/register", json={
            "name": "Test Owner", "email": unique, "password": "secret123", "role": "owner"
        })
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["user"]["role"] == "owner"
        assert body["user"]["plan"] == "free"
        pytest.free_owner_token = body["token"]
        pytest.free_owner_email = unique

    def test_duplicate_email_register(self):
        email = pytest.free_owner_email
        r = requests.post(f"{API}/auth/register", json={
            "name": "Dup", "email": email, "password": "secret123", "role": "owner"
        })
        assert r.status_code == 400

    def test_login_invalid_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrongpass"})
        assert r.status_code == 401

    def test_logout(self):
        r = requests.post(f"{API}/auth/logout")
        assert r.status_code == 200

    def test_google_session_invalid(self):
        r = requests.post(f"{API}/auth/google/session", json={"session_id": "bogus_xxxxxxx"})
        assert r.status_code == 401


# ---------------- Business + Services (Free plan) ----------------
class TestFreeOwnerFlow:
    def test_create_business_auto_slug(self):
        token = pytest.free_owner_token
        r = requests.post(f"{API}/me/business",
                          headers=auth_headers(token),
                          json={"name": "TEST Free Biz", "category": "Other", "timezone": "UTC"})
        assert r.status_code == 200, r.text
        biz = r.json()
        assert biz["slug"].startswith("test-free-biz")
        # default Mon-Fri availability (5 entries)
        avails = biz["availability"]
        assert len(avails) == 5
        assert {a["day_of_week"] for a in avails} == {0, 1, 2, 3, 4}
        pytest.free_biz_slug = biz["slug"]
        pytest.free_biz_id = biz["id"]

    def test_get_business(self):
        token = pytest.free_owner_token
        r = requests.get(f"{API}/me/business", headers=auth_headers(token))
        assert r.status_code == 200
        assert r.json()["id"] == pytest.free_biz_id

    def test_update_business_availability(self):
        token = pytest.free_owner_token
        new_avail = [{"day_of_week": d, "start_time": "10:00", "end_time": "18:00"} for d in range(7)]
        r = requests.put(f"{API}/me/business",
                         headers=auth_headers(token),
                         json={"availability": new_avail, "location": "Remote"})
        assert r.status_code == 200
        biz = r.json()
        assert len(biz["availability"]) == 7
        assert biz["location"] == "Remote"

    def test_create_service_free_plan_buffer_forced_zero(self):
        token = pytest.free_owner_token
        r = requests.post(f"{API}/me/services",
                          headers=auth_headers(token),
                          json={"name": "Haircut", "duration_minutes": 30, "price_cents": 2500, "buffer_minutes": 15})
        assert r.status_code == 200, r.text
        svc = r.json()
        assert svc["buffer_minutes"] == 0  # forced to 0 on free plan
        pytest.free_svc_id = svc["id"]

    def test_free_plan_service_limit(self):
        token = pytest.free_owner_token
        # we already created 1 service. Create 9 more (total 10) then 11th should fail.
        for i in range(9):
            r = requests.post(f"{API}/me/services",
                              headers=auth_headers(token),
                              json={"name": f"Svc{i}", "duration_minutes": 30, "price_cents": 1000})
            assert r.status_code == 200, f"svc{i}: {r.text}"
        # 11th
        r = requests.post(f"{API}/me/services",
                          headers=auth_headers(token),
                          json={"name": "Overflow", "duration_minutes": 30, "price_cents": 1000})
        assert r.status_code == 402, r.text

    def test_update_and_delete_service(self):
        token = pytest.free_owner_token
        svc_id = pytest.free_svc_id
        r = requests.put(f"{API}/me/services/{svc_id}",
                         headers=auth_headers(token),
                         json={"name": "Haircut V2", "buffer_minutes": 10})
        assert r.status_code == 200
        svc = r.json()
        assert svc["name"] == "Haircut V2"
        assert svc["buffer_minutes"] == 0  # buffer still 0 on free
        # Delete one of the others (list services)
        lst = requests.get(f"{API}/me/services", headers=auth_headers(token)).json()
        del_id = [s["id"] for s in lst if s["name"].startswith("Svc")][0]
        rd = requests.delete(f"{API}/me/services/{del_id}", headers=auth_headers(token))
        assert rd.status_code == 200


# ---------------- Marketplace + Slots ----------------
class TestMarketplace:
    def test_list_marketplace(self):
        r = requests.get(f"{API}/marketplace/businesses")
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list)
        slugs = [b["slug"] for b in items]
        assert DEMO_SLUG in slugs

    def test_filter_by_category_and_search(self):
        r = requests.get(f"{API}/marketplace/businesses", params={"category": "Beauty & Wellness"})
        assert r.status_code == 200
        for b in r.json():
            assert b["category"] == "Beauty & Wellness"

        r = requests.get(f"{API}/marketplace/businesses", params={"search": "Acme"})
        assert r.status_code == 200
        assert any("Acme" in b["name"] for b in r.json())

    def test_get_business_detail(self):
        r = requests.get(f"{API}/marketplace/businesses/{DEMO_SLUG}")
        assert r.status_code == 200
        body = r.json()
        assert body["slug"] == DEMO_SLUG
        assert isinstance(body["services"], list) and len(body["services"]) >= 1
        for s in body["services"]:
            assert s["is_active"] is True
        pytest.demo_biz = body
        pytest.demo_service = body["services"][0]

    def test_available_slots(self):
        svc = pytest.demo_service
        # Acme has Mon-Sat availability (per seed). Pick next Monday for safety
        date_str = next_weekday(0)
        r = requests.get(f"{API}/marketplace/businesses/{DEMO_SLUG}/available-slots",
                         params={"date": date_str, "service_id": svc["id"]})
        assert r.status_code == 200, r.text
        body = r.json()
        assert "slots" in body and isinstance(body["slots"], list)
        assert body["duration_minutes"] == svc["duration_minutes"]
        pytest.test_date = date_str
        pytest.first_slot = body["slots"][0] if body["slots"] else None


# ---------------- Bookings ----------------
class TestBookings:
    def test_create_booking_demo(self):
        svc = pytest.demo_service
        date_str = pytest.test_date
        slot = pytest.first_slot
        assert slot, "No slot available"
        r = requests.post(f"{API}/bookings", json={
            "business_slug": DEMO_SLUG,
            "service_id": svc["id"],
            "date": date_str,
            "start_time": slot,
            "guest_name": "TEST Guest",
            "guest_email": "test_guest@example.com",
            "guest_phone": "+1234567890",
            "notes": "pytest booking",
        })
        assert r.status_code == 200, r.text
        bk = r.json()
        assert bk["status"] == "confirmed"
        assert bk["manage_token"]
        pytest.booking_token = bk["manage_token"]
        pytest.booking_slot = slot
        pytest.booking_date = date_str

    def test_overlapping_booking_blocked(self):
        svc = pytest.demo_service
        r = requests.post(f"{API}/bookings", json={
            "business_slug": DEMO_SLUG,
            "service_id": svc["id"],
            "date": pytest.booking_date,
            "start_time": pytest.booking_slot,
            "guest_name": "Other",
            "guest_email": "other@example.com",
        })
        assert r.status_code == 400, r.text

    def test_outside_availability_blocked(self):
        svc = pytest.demo_service
        r = requests.post(f"{API}/bookings", json={
            "business_slug": DEMO_SLUG,
            "service_id": svc["id"],
            "date": pytest.booking_date,
            "start_time": "03:00",
            "guest_name": "Night",
            "guest_email": "night@example.com",
        })
        assert r.status_code == 400

    def test_get_by_manage_token(self):
        r = requests.get(f"{API}/bookings/manage/{pytest.booking_token}")
        assert r.status_code == 200
        assert r.json()["manage_token"] == pytest.booking_token

    def test_reschedule_booking(self):
        # Pick another available slot
        svc = pytest.demo_service
        date_str = pytest.booking_date
        r = requests.get(f"{API}/marketplace/businesses/{DEMO_SLUG}/available-slots",
                         params={"date": date_str, "service_id": svc["id"]})
        slots = r.json()["slots"]
        new_slot = next((s for s in slots if s != pytest.booking_slot), None)
        assert new_slot
        r = requests.post(f"{API}/bookings/manage/{pytest.booking_token}/reschedule",
                          json={"date": date_str, "start_time": new_slot})
        assert r.status_code == 200, r.text
        assert r.json()["start_time"] == new_slot

    def test_cancel_booking(self):
        r = requests.post(f"{API}/bookings/manage/{pytest.booking_token}/cancel")
        assert r.status_code == 200
        assert r.json()["status"] == "cancelled"

    def test_cannot_reschedule_cancelled(self):
        r = requests.post(f"{API}/bookings/manage/{pytest.booking_token}/reschedule",
                          json={"date": pytest.booking_date, "start_time": "10:00"})
        assert r.status_code == 400


# ---------------- Plan tier ----------------
class TestPlan:
    def test_upgrade_to_paid(self):
        token = pytest.free_owner_token
        r = requests.post(f"{API}/me/plan/upgrade",
                          headers=auth_headers(token),
                          json={"mode": "mock"})
        assert r.status_code == 200
        assert r.json()["plan"] == "paid"
        # Verify with /auth/me
        r = requests.get(f"{API}/auth/me", headers=auth_headers(token))
        assert r.json()["plan"] == "paid"

    def test_paid_plan_saves_buffer(self):
        token = pytest.free_owner_token
        # Get existing services
        svcs = requests.get(f"{API}/me/services", headers=auth_headers(token)).json()
        sid = svcs[0]["id"]
        r = requests.put(f"{API}/me/services/{sid}",
                         headers=auth_headers(token),
                         json={"buffer_minutes": 20})
        assert r.status_code == 200
        assert r.json()["buffer_minutes"] == 20

    def test_cancel_plan(self):
        token = pytest.free_owner_token
        r = requests.post(f"{API}/me/plan/cancel", headers=auth_headers(token))
        assert r.status_code == 200
        assert r.json()["plan"] == "free"


# ---------------- Stats ----------------
class TestStats:
    def test_stats_shape(self):
        # Login admin again (cookie deletes shouldn't affect bearer)
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        token = r.json()["token"]
        r = requests.get(f"{API}/me/stats", headers=auth_headers(token))
        assert r.status_code == 200
        s = r.json()
        for k in ("this_month_bookings", "this_month_revenue_cents", "active_services",
                  "total_bookings", "plan", "limit_services", "limit_bookings_per_month"):
            assert k in s, f"missing {k}"
        assert s["limit_services"] == 10
        assert s["limit_bookings_per_month"] == 10


# ---------------- Mock emails ----------------
class TestMockEmails:
    def test_mock_emails_populated(self):
        r = requests.get(f"{API}/mock-emails")
        assert r.status_code == 200
        emails = r.json()
        assert isinstance(emails, list)
        # Should have at least confirmation + cancel from previous test
        subjects = " ".join(e["subject"] for e in emails)
        assert "confirmed" in subjects.lower() or "cancelled" in subjects.lower()
