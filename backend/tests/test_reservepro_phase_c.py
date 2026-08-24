"""Phase C: Featured spotlight (Stripe), reviews, radius recommendations."""
import os
import pytest
import requests
from datetime import datetime

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"

OWNER_EMAIL = "admin@reservepro.com"
OWNER_PASS = "admin123456"
SUPER_EMAIL = "superadmin@reservepro.com"
SUPER_PASS = "superadmin123456"
DEMO_SLUG = "acme-salon-spa"
ADMIN_SLUG = "test-free-biz"  # non-featured business used for toggle test (spec said reserve-pro-27 but no such business exists)


def _login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=15)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def owner_token():
    return _login(OWNER_EMAIL, OWNER_PASS)


@pytest.fixture(scope="module")
def super_token():
    return _login(SUPER_EMAIL, SUPER_PASS)


def _auth(t):
    return {"Authorization": f"Bearer {t}"}


# ---------- PAYMENTS ----------
class TestPaymentsCheckout:
    def test_featured_checkout_creates_session(self, owner_token):
        r = requests.post(f"{API}/payments/checkout", headers=_auth(owner_token),
                          json={"item_type": "featured", "origin_url": BASE_URL})
        assert r.status_code == 200, r.text
        data = r.json()
        assert "checkout_url" in data and data["checkout_url"].startswith("https://checkout.stripe.com")
        assert "session_id" in data and data["session_id"].startswith("cs_")
        # persist for status test
        pytest.featured_session_id = data["session_id"]

    def test_plan_checkout_creates_subscription_session(self, owner_token):
        r = requests.post(f"{API}/payments/checkout", headers=_auth(owner_token),
                          json={"item_type": "plan", "package_slug": "paid", "origin_url": BASE_URL})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["checkout_url"].startswith("https://checkout.stripe.com")
        assert data["session_id"].startswith("cs_")
        pytest.plan_session_id = data["session_id"]

    def test_payment_status_pending(self, owner_token):
        sid = getattr(pytest, "featured_session_id", None)
        assert sid
        r = requests.get(f"{API}/payments/status/{sid}", headers=_auth(owner_token))
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["payment_status"] in ("pending", "unpaid")
        assert data["item_type"] == "featured"

    def test_checkout_requires_auth(self):
        r = requests.post(f"{API}/payments/checkout", json={"item_type": "featured", "origin_url": BASE_URL})
        assert r.status_code in (401, 403)


# ---------- ADMIN FEATURED TOGGLE ----------
class TestAdminFeaturedToggle:
    def test_owner_cannot_toggle_featured(self, owner_token):
        r = requests.put(f"{API}/admin/businesses/{ADMIN_SLUG}/featured",
                         headers=_auth(owner_token), json={"is_featured": True})
        assert r.status_code in (401, 403)

    def test_super_admin_toggle_on_then_off(self, super_token):
        # capture current state to restore
        cur = requests.get(f"{API}/marketplace/businesses/{ADMIN_SLUG}").json()
        original_featured = bool(cur.get("is_featured"))

        r_on = requests.put(f"{API}/admin/businesses/{ADMIN_SLUG}/featured",
                            headers=_auth(super_token), json={"is_featured": True, "days": 30})
        assert r_on.status_code == 200, r_on.text
        assert r_on.json()["is_featured"] is True
        assert r_on.json().get("featured_until")

        biz = requests.get(f"{API}/marketplace/businesses/{ADMIN_SLUG}").json()
        assert biz["is_featured"] is True

        r_off = requests.put(f"{API}/admin/businesses/{ADMIN_SLUG}/featured",
                             headers=_auth(super_token), json={"is_featured": False})
        assert r_off.status_code == 200, r_off.text
        assert r_off.json()["is_featured"] is False

        # restore original state
        if original_featured:
            requests.put(f"{API}/admin/businesses/{ADMIN_SLUG}/featured",
                         headers=_auth(super_token), json={"is_featured": True, "days": 30})

    def test_marketplace_featured_sorted_first(self, super_token):
        # ensure acme is featured
        requests.put(f"{API}/admin/businesses/{DEMO_SLUG}/featured",
                     headers=_auth(super_token), json={"is_featured": True, "days": 30})
        r = requests.get(f"{API}/marketplace/businesses")
        assert r.status_code == 200
        items = r.json()
        assert len(items) >= 1
        # First items should have is_featured=True if any featured exist
        featured_flags = [b["is_featured"] for b in items]
        # Sorted so all True precede any False
        first_false = next((i for i, f in enumerate(featured_flags) if not f), len(featured_flags))
        assert all(featured_flags[:first_false]), "Featured businesses should be listed first"
        # avg_rating/review_count fields present
        for b in items:
            assert "avg_rating" in b
            assert "review_count" in b


# ---------- REVIEWS ----------
class TestReviews:
    def _create_booking(self):
        # find a service
        biz = requests.get(f"{API}/marketplace/businesses/{DEMO_SLUG}").json()
        svc = biz["services"][0]
        # find slot in next week
        from datetime import date, timedelta
        for delta in range(1, 10):
            d = (date.today() + timedelta(days=delta)).isoformat()
            slots_resp = requests.get(f"{API}/marketplace/businesses/{DEMO_SLUG}/available-slots",
                                 params={"date": d, "service_id": svc["id"]}).json()
            slots = slots_resp.get("slots") if isinstance(slots_resp, dict) else slots_resp
            if isinstance(slots, list) and slots:
                start = slots[0]
                r = requests.post(f"{API}/bookings", json={
                    "business_slug": DEMO_SLUG,
                    "service_id": svc["id"],
                    "date": d,
                    "start_time": start,
                    "guest_name": "TEST_ReviewGuest",
                    "guest_email": f"test_review_{datetime.utcnow().timestamp()}@example.com",
                })
                assert r.status_code in (200, 201), r.text
                return r.json()
        pytest.skip("No available slot found")

    def test_review_happy_path_and_duplicate(self):
        booking = self._create_booking()
        tok = booking["manage_token"]

        r = requests.post(f"{API}/bookings/manage/{tok}/review",
                          json={"rating": 5, "comment": "TEST_review great"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["rating"] == 5
        assert "TEST_review" in data["comment"]

        # duplicate
        r2 = requests.post(f"{API}/bookings/manage/{tok}/review",
                           json={"rating": 4, "comment": "again"})
        assert r2.status_code == 400

        # verify appears in biz payload
        biz = requests.get(f"{API}/marketplace/businesses/{DEMO_SLUG}").json()
        assert biz["review_count"] >= 1
        assert biz["avg_rating"] is not None
        assert any(rv["id"] == data["id"] for rv in biz["reviews"])

    def test_review_invalid_rating(self):
        booking = self._create_booking()
        tok = booking["manage_token"]
        r_hi = requests.post(f"{API}/bookings/manage/{tok}/review", json={"rating": 6, "comment": "x"})
        assert r_hi.status_code == 422
        r_lo = requests.post(f"{API}/bookings/manage/{tok}/review", json={"rating": 0, "comment": "x"})
        assert r_lo.status_code == 422

    def test_review_cancelled_booking_rejected(self):
        booking = self._create_booking()
        tok = booking["manage_token"]
        cx = requests.post(f"{API}/bookings/manage/{tok}/cancel")
        assert cx.status_code == 200
        r = requests.post(f"{API}/bookings/manage/{tok}/review", json={"rating": 5, "comment": "post-cancel"})
        assert r.status_code == 400

    def test_review_invalid_token(self):
        r = requests.post(f"{API}/bookings/manage/DOES_NOT_EXIST/review",
                          json={"rating": 5, "comment": "x"})
        assert r.status_code == 404


# ---------- RECOMMENDATIONS / RADIUS ----------
class TestRecommendations:
    def test_recommendations_with_wide_radius(self):
        r = requests.get(f"{API}/marketplace/recommendations",
                         params={"lat": 40.6782, "lng": -73.9442, "max_km": 150})
        assert r.status_code == 200, r.text
        items = r.json()
        assert isinstance(items, list)
        # If any, must have distance_km
        for b in items:
            assert "distance_km" in b and b["distance_km"] is not None
            assert b["distance_km"] <= 150

    def test_recommendations_narrow_radius_filters(self):
        wide = requests.get(f"{API}/marketplace/recommendations",
                            params={"lat": 40.6782, "lng": -73.9442, "max_km": 150}).json()
        narrow = requests.get(f"{API}/marketplace/recommendations",
                              params={"lat": 40.6782, "lng": -73.9442, "max_km": 1}).json()
        assert len(narrow) <= len(wide)
        for b in narrow:
            assert b["distance_km"] <= 1
