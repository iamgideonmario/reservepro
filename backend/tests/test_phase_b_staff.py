"""Phase B tests: Staff CRUD with multi_staff gating + Optional pricing (price_visible)."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://reserve-pro-27.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

OWNER_EMAIL = "admin@reservepro.com"
OWNER_PASSWORD = "admin123456"
SUPERADMIN_EMAIL = "superadmin@reservepro.com"
SUPERADMIN_PASSWORD = "superadmin123456"


def _login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _hdr(t):
    return {"Authorization": f"Bearer {t}"}


@pytest.fixture(scope="module")
def owner_token():
    return _login(OWNER_EMAIL, OWNER_PASSWORD)


@pytest.fixture(scope="module")
def super_token():
    return _login(SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD)


@pytest.fixture(scope="module")
def free_owner():
    """Register a fresh free-plan owner, create a business for them."""
    email = f"TEST_owner_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={
        "name": "Free Owner",
        "email": email,
        "password": "testpass123",
        "role": "owner",
    }, timeout=30)
    assert r.status_code == 200, r.text
    token = r.json()["token"]
    user = r.json()["user"]
    # create business
    rb = requests.post(f"{API}/me/business", headers=_hdr(token), json={
        "name": f"TEST Biz {uuid.uuid4().hex[:6]}",
        "category": "Beauty & Wellness",
    }, timeout=30)
    assert rb.status_code == 200, rb.text
    biz = rb.json()
    return {"token": token, "email": email, "slug": biz["slug"], "user": user}


# ============== STAFF CRUD ==============
class TestStaffCRUD:
    def test_list_staff_owner(self, owner_token):
        r = requests.get(f"{API}/me/staff", headers=_hdr(owner_token), timeout=30)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_create_staff_manager_role(self, owner_token):
        payload = {"name": f"TEST_Staff_{uuid.uuid4().hex[:6]}", "email": f"TEST_staff_{uuid.uuid4().hex[:6]}@x.com",
                   "role": "manager", "position": "Head Stylist"}
        r = requests.post(f"{API}/me/staff", headers=_hdr(owner_token), json=payload, timeout=30)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["role"] == "manager"
        assert data["name"] == payload["name"]
        assert data["position"] == "Head Stylist"
        assert "id" in data
        sid = data["id"]
        # verify via list
        rl = requests.get(f"{API}/me/staff", headers=_hdr(owner_token), timeout=30)
        ids = [s["id"] for s in rl.json()]
        assert sid in ids
        # cleanup
        rd = requests.delete(f"{API}/me/staff/{sid}", headers=_hdr(owner_token), timeout=30)
        assert rd.status_code == 200

    def test_update_staff(self, owner_token):
        # create
        r = requests.post(f"{API}/me/staff", headers=_hdr(owner_token), json={
            "name": "TEST_ToUpdate", "role": "staff"
        }, timeout=30)
        assert r.status_code == 200
        sid = r.json()["id"]
        # update
        ru = requests.put(f"{API}/me/staff/{sid}", headers=_hdr(owner_token),
                          json={"name": "TEST_Updated", "role": "viewer", "is_active": False}, timeout=30)
        assert ru.status_code == 200
        data = ru.json()
        assert data["name"] == "TEST_Updated"
        assert data["role"] == "viewer"
        assert data["is_active"] is False
        # cleanup
        requests.delete(f"{API}/me/staff/{sid}", headers=_hdr(owner_token), timeout=30)

    def test_delete_staff(self, owner_token):
        r = requests.post(f"{API}/me/staff", headers=_hdr(owner_token), json={"name": "TEST_ToDelete"}, timeout=30)
        sid = r.json()["id"]
        rd = requests.delete(f"{API}/me/staff/{sid}", headers=_hdr(owner_token), timeout=30)
        assert rd.status_code == 200
        # verify gone via list
        rl = requests.get(f"{API}/me/staff", headers=_hdr(owner_token), timeout=30)
        ids = [s["id"] for s in rl.json()]
        assert sid not in ids
        # delete again -> 404
        rd2 = requests.delete(f"{API}/me/staff/{sid}", headers=_hdr(owner_token), timeout=30)
        assert rd2.status_code == 404

    def test_invalid_role_422(self, owner_token):
        r = requests.post(f"{API}/me/staff", headers=_hdr(owner_token),
                         json={"name": "TEST_BadRole", "role": "ceo"}, timeout=30)
        assert r.status_code == 422


# ============== MULTI_STAFF GATING ==============
class TestMultiStaffGating:
    def test_free_owner_first_staff_ok_second_blocked(self, free_owner, super_token):
        token = free_owner["token"]
        slug = free_owner["slug"]
        # 1st staff - succeeds
        r1 = requests.post(f"{API}/me/staff", headers=_hdr(token),
                          json={"name": "TEST_first", "role": "manager"}, timeout=30)
        assert r1.status_code == 200, r1.text
        # 2nd active staff - blocked 402
        r2 = requests.post(f"{API}/me/staff", headers=_hdr(token),
                          json={"name": "TEST_second", "role": "staff"}, timeout=30)
        assert r2.status_code == 402, r2.text
        assert "Multi-staff" in r2.json().get("detail", "") or "Paid plan" in r2.json().get("detail", "")

        # Super admin upgrades business to paid package
        ru = requests.put(f"{API}/admin/businesses/{slug}/package", headers=_hdr(super_token),
                         json={"package_slug": "paid"}, timeout=30)
        assert ru.status_code == 200, ru.text

        # 2nd staff now succeeds
        r3 = requests.post(f"{API}/me/staff", headers=_hdr(token),
                          json={"name": "TEST_second_v2", "role": "staff"}, timeout=30)
        assert r3.status_code == 200, r3.text


# ============== AUTH/ROLE PROTECTION ==============
class TestStaffAuthProtection:
    def test_unauthenticated_401(self):
        r = requests.get(f"{API}/me/staff", timeout=30)
        assert r.status_code == 401

    def test_customer_403(self):
        email = f"TEST_cust_{uuid.uuid4().hex[:8]}@example.com"
        rr = requests.post(f"{API}/auth/register", json={
            "name": "Cust", "email": email, "password": "testpass123", "role": "customer"
        }, timeout=30)
        assert rr.status_code == 200
        ct = rr.json()["token"]
        r1 = requests.get(f"{API}/me/staff", headers=_hdr(ct), timeout=30)
        assert r1.status_code == 403
        r2 = requests.post(f"{API}/me/staff", headers=_hdr(ct), json={"name": "X"}, timeout=30)
        assert r2.status_code == 403
        r3 = requests.put(f"{API}/me/staff/anything", headers=_hdr(ct), json={"name": "X"}, timeout=30)
        assert r3.status_code == 403
        r4 = requests.delete(f"{API}/me/staff/anything", headers=_hdr(ct), timeout=30)
        assert r4.status_code == 403


# ============== OPTIONAL PRICING (price_visible) ==============
class TestPriceVisible:
    def test_create_service_default_price_visible_true(self, owner_token):
        r = requests.post(f"{API}/me/services", headers=_hdr(owner_token), json={
            "name": f"TEST_svc_default_{uuid.uuid4().hex[:6]}",
            "duration_minutes": 30, "price_cents": 5000
        }, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["price_visible"] is True
        requests.delete(f"{API}/me/services/{d['id']}", headers=_hdr(owner_token), timeout=30)

    def test_create_service_price_visible_false(self, owner_token):
        r = requests.post(f"{API}/me/services", headers=_hdr(owner_token), json={
            "name": f"TEST_svc_hidden_{uuid.uuid4().hex[:6]}",
            "duration_minutes": 45, "price_cents": 12000, "price_visible": False
        }, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["price_visible"] is False
        sid = d["id"]
        # verify GET list
        rl = requests.get(f"{API}/me/services", headers=_hdr(owner_token), timeout=30)
        match = next((s for s in rl.json() if s["id"] == sid), None)
        assert match and match["price_visible"] is False
        # PUT to flip
        ru = requests.put(f"{API}/me/services/{sid}", headers=_hdr(owner_token),
                          json={"price_visible": True}, timeout=30)
        assert ru.status_code == 200
        assert ru.json()["price_visible"] is True
        # flip back
        requests.put(f"{API}/me/services/{sid}", headers=_hdr(owner_token), json={"price_visible": False}, timeout=30)
        # cleanup
        requests.delete(f"{API}/me/services/{sid}", headers=_hdr(owner_token), timeout=30)

    def test_marketplace_surfaces_price_visible(self, owner_token):
        # Find the owner's business slug
        rb = requests.get(f"{API}/me/business", headers=_hdr(owner_token), timeout=30)
        biz = rb.json()
        slug = biz["slug"]
        r = requests.get(f"{API}/marketplace/businesses/{slug}", timeout=30)
        assert r.status_code == 200
        data = r.json()
        assert "services" in data
        for s in data["services"]:
            assert "price_visible" in s
            assert isinstance(s["price_visible"], bool)


# ============== REGRESSION: bookings retain snapshot price ==============
class TestBookingRegression:
    def test_booking_creation_persists_price(self, owner_token):
        # Create a fresh active service with price_visible=True for the booking flow
        # (just rely on existing service in admin@reservepro.com business)
        rb = requests.get(f"{API}/me/business", headers=_hdr(owner_token), timeout=30)
        biz = rb.json()
        slug = biz["slug"]
        rs = requests.get(f"{API}/marketplace/businesses/{slug}", timeout=30)
        svcs = rs.json()["services"]
        # pick an active service whose price > 0 and price_visible True for predictable assertion
        svc = next((s for s in svcs if s["is_active"] and s["price_cents"] > 0), None)
        if not svc:
            pytest.skip("No paid-active service available")
        # Find a slot: ask available-slots for next Monday
        from datetime import date, timedelta
        today = date.today()
        target = today + timedelta(days=(7 - today.weekday()) % 7 or 7)
        d_str = target.isoformat()
        rsl = requests.get(f"{API}/marketplace/businesses/{slug}/available-slots",
                          params={"date": d_str, "service_id": svc["id"]}, timeout=30)
        if rsl.status_code != 200 or not rsl.json().get("slots"):
            pytest.skip("No slots available")
        slot = rsl.json()["slots"][0]
        rb2 = requests.post(f"{API}/bookings", json={
            "business_slug": slug, "service_id": svc["id"], "date": d_str, "start_time": slot,
            "guest_name": "TEST Guest", "guest_email": f"TEST_g_{uuid.uuid4().hex[:6]}@x.com",
        }, timeout=30)
        assert rb2.status_code == 200, rb2.text
        booking = rb2.json()
        assert booking["price_cents"] == svc["price_cents"]
        assert booking["status"] == "confirmed"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
