"""
Phase A admin-foundation tests for ReservePro.
Covers: super admin seed/login, admin RBAC, packages CRUD, package-driven
limit enforcement, banners CRUD + audience filter, public site endpoints,
admin user mgmt, business package override, admin stats and regression
on the buffer_time gate.
"""
import os
import uuid
import pytest
import requests
from datetime import datetime, timedelta

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://reserve-pro-27.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

SUPER_EMAIL = "superadmin@reservepro.com"
SUPER_PWD = "superadmin123456"
OWNER_EMAIL = "admin@reservepro.com"
OWNER_PWD = "admin123456"


def _auth(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def _login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"login {email} failed: {r.status_code} {r.text}"
    return r.json()["token"]


def _register(role="owner"):
    email = f"TEST_{uuid.uuid4().hex[:10]}@example.com"
    r = requests.post(f"{API}/auth/register", json={"name": "TEST User", "email": email, "password": "secret123", "role": role})
    assert r.status_code == 200, r.text
    return r.json()["token"], email


def next_weekday(weekday: int) -> str:
    today = datetime.utcnow().date()
    days = (weekday - today.weekday()) % 7
    if days == 0:
        days = 7
    return (today + timedelta(days=days)).isoformat()


# ---------------- Super-admin auth ----------------
class TestSuperAdminAuth:
    def test_super_admin_login(self):
        token = _login(SUPER_EMAIL, SUPER_PWD)
        pytest.super_token = token
        assert isinstance(token, str) and len(token) > 10

    def test_super_admin_me(self):
        token = getattr(pytest, "super_token", None) or _login(SUPER_EMAIL, SUPER_PWD)
        pytest.super_token = token
        r = requests.get(f"{API}/admin/me", headers=_auth(token))
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["role"] == "super_admin"
        assert isinstance(data["all_permissions"], list) and len(data["all_permissions"]) >= 5
        for p in ["manage_users", "manage_packages", "manage_banners", "manage_settings", "manage_businesses"]:
            assert p in data["all_permissions"]


# ---------------- RBAC ----------------
class TestAdminRBAC:
    def test_owner_blocked_from_admin(self):
        owner_token = _login(OWNER_EMAIL, OWNER_PWD)
        pytest.owner_token = owner_token
        r = requests.get(f"{API}/admin/me", headers=_auth(owner_token))
        assert r.status_code == 403

    def test_customer_blocked_from_admin(self):
        cust_token, _ = _register(role="customer")
        r = requests.get(f"{API}/admin/packages", headers=_auth(cust_token))
        assert r.status_code == 403

    def test_admin_without_perm_blocked(self):
        super_token = getattr(pytest, "super_token", None) or _login(SUPER_EMAIL, SUPER_PWD)
        # create restricted admin (only manage_banners)
        email = f"TEST_admin_{uuid.uuid4().hex[:6]}@example.com"
        r = requests.post(f"{API}/admin/admins", headers=_auth(super_token),
                          json={"name": "Restricted Admin", "email": email, "password": "secret123", "permissions": ["manage_banners"]})
        assert r.status_code == 200, r.text
        pytest.restricted_admin_email = email
        pytest.restricted_admin_id = r.json()["user_id"]
        tk = _login(email, "secret123")
        pytest.restricted_admin_token = tk
        # Should be allowed for /admin/me but denied for /admin/users (manage_users)
        r2 = requests.get(f"{API}/admin/me", headers=_auth(tk))
        assert r2.status_code == 200
        r3 = requests.get(f"{API}/admin/users", headers=_auth(tk))
        assert r3.status_code == 403
        r4 = requests.get(f"{API}/admin/banners", headers=_auth(tk))
        assert r4.status_code == 200  # has manage_banners

    def test_only_super_admin_can_create_admin(self):
        tk = getattr(pytest, "restricted_admin_token", None)
        r = requests.post(f"{API}/admin/admins", headers=_auth(tk),
                          json={"name": "X", "email": f"TEST_{uuid.uuid4().hex[:6]}@ex.com", "password": "secret123", "permissions": []})
        assert r.status_code == 403


# ---------------- Packages CRUD ----------------
class TestPackagesCRUD:
    def test_list_packages_includes_system(self):
        super_token = getattr(pytest, "super_token", None) or _login(SUPER_EMAIL, SUPER_PWD)
        r = requests.get(f"{API}/admin/packages", headers=_auth(super_token))
        assert r.status_code == 200
        pkgs = r.json()
        slugs = {p["slug"] for p in pkgs}
        assert "free" in slugs and "paid" in slugs
        for p in pkgs:
            if p["slug"] in ("free", "paid"):
                assert p.get("is_system") is True

    def test_create_custom_package(self):
        super_token = pytest.super_token
        slug = f"gold-{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{API}/admin/packages", headers=_auth(super_token), json={
            "name": "Gold Test", "slug": slug, "monthly_price_cents": 9900,
            "max_services": None, "max_bookings_per_month": None,
            "features": {"buffer_time": True, "analytics": True},
            "hide_powered_by": True, "show_ads_on_business_page": False, "is_active": True, "sort_order": 5,
        })
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["slug"] == slug and body["is_system"] is False
        pytest.custom_pkg_slug = slug

    def test_update_custom_package(self):
        super_token = pytest.super_token
        r = requests.put(f"{API}/admin/packages/{pytest.custom_pkg_slug}", headers=_auth(super_token),
                         json={"monthly_price_cents": 12900, "max_services": 50})
        assert r.status_code == 200
        assert r.json()["monthly_price_cents"] == 12900
        assert r.json()["max_services"] == 50

    def test_cannot_delete_system_package(self):
        super_token = pytest.super_token
        r = requests.delete(f"{API}/admin/packages/free", headers=_auth(super_token))
        assert r.status_code == 400
        r2 = requests.delete(f"{API}/admin/packages/paid", headers=_auth(super_token))
        assert r2.status_code == 400

    def test_delete_custom_package_resets_users(self):
        super_token = pytest.super_token
        # Move a fresh owner onto the custom pkg first
        owner_tk, owner_email = _register(role="owner")
        # need a business for that owner so admin override works
        biz_name = f"TESTBiz-{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{API}/me/business", headers=_auth(owner_tk),
                          json={"name": biz_name, "description": "x", "category": "Other", "city": "NYC"})
        assert r.status_code == 200, r.text
        biz_slug = r.json()["slug"]
        pkg_slug = pytest.custom_pkg_slug
        r2 = requests.put(f"{API}/admin/businesses/{biz_slug}/package", headers=_auth(super_token),
                          json={"package_slug": pkg_slug})
        assert r2.status_code == 200
        # Now delete the custom package
        r3 = requests.delete(f"{API}/admin/packages/{pkg_slug}", headers=_auth(super_token))
        assert r3.status_code == 200, r3.text
        # User reset to free
        me = requests.get(f"{API}/auth/me", headers=_auth(owner_tk)).json()
        assert me["plan"] == "free"


# ---------------- Package-driven limit enforcement ----------------
class TestPackageLimits:
    def test_service_limit_and_unlimited_override(self):
        super_token = getattr(pytest, "super_token", None) or _login(SUPER_EMAIL, SUPER_PWD)
        owner_tk, owner_email = _register(role="owner")
        biz_name = f"LimitsBiz-{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{API}/me/business", headers=_auth(owner_tk),
                          json={"name": biz_name, "description": "x", "category": "Other", "city": "NYC"})
        assert r.status_code == 200, r.text
        biz_slug = r.json()["slug"]

        # Create up to 10 services (free pkg cap)
        for i in range(10):
            r = requests.post(f"{API}/me/services", headers=_auth(owner_tk),
                              json={"name": f"S{i}", "duration_minutes": 30, "price_cents": 1000, "currency": "USD"})
            assert r.status_code == 200, f"svc {i} failed {r.text}"

        # 11th should 402
        r = requests.post(f"{API}/me/services", headers=_auth(owner_tk),
                          json={"name": "S11", "duration_minutes": 30, "price_cents": 1000, "currency": "USD"})
        assert r.status_code == 402, r.text

        # Create custom unlimited package
        unl_slug = f"unl-{uuid.uuid4().hex[:6]}"
        rc = requests.post(f"{API}/admin/packages", headers=_auth(super_token),
                           json={"name": "Unlimited", "slug": unl_slug, "monthly_price_cents": 0,
                                 "max_services": None, "max_bookings_per_month": None,
                                 "features": {"buffer_time": True}, "hide_powered_by": True,
                                 "show_ads_on_business_page": False, "is_active": True, "sort_order": 9})
        assert rc.status_code == 200, rc.text

        # Override that business to unlimited pkg
        ro = requests.put(f"{API}/admin/businesses/{biz_slug}/package", headers=_auth(super_token),
                          json={"package_slug": unl_slug})
        assert ro.status_code == 200, ro.text

        # 11th service should now succeed
        r = requests.post(f"{API}/me/services", headers=_auth(owner_tk),
                          json={"name": "S11ok", "duration_minutes": 30, "price_cents": 1000, "currency": "USD"})
        assert r.status_code == 200, r.text

        pytest.limits_owner_tk = owner_tk
        pytest.limits_biz_slug = biz_slug
        pytest.limits_unl_pkg = unl_slug


# ---------------- Buffer-time gate ----------------
class TestBufferGate:
    def test_free_owner_buffer_forced_zero_and_paid_save(self):
        super_token = getattr(pytest, "super_token", None) or _login(SUPER_EMAIL, SUPER_PWD)
        owner_tk, _ = _register(role="owner")
        biz_name = f"BufBiz-{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{API}/me/business", headers=_auth(owner_tk),
                          json={"name": biz_name, "description": "x", "category": "Other", "city": "NYC"})
        assert r.status_code == 200
        biz_slug = r.json()["slug"]

        # Create svc with buffer 15 — should be forced to 0 on free
        r = requests.post(f"{API}/me/services", headers=_auth(owner_tk),
                          json={"name": "BufSvc", "duration_minutes": 30, "price_cents": 1000, "buffer_minutes": 15, "currency": "USD"})
        assert r.status_code == 200
        svc = r.json()
        assert svc["buffer_minutes"] == 0, "Free owner should have buffer forced to 0"
        svc_id = svc["id"]

        # Upgrade to paid via admin override
        r2 = requests.put(f"{API}/admin/businesses/{biz_slug}/package", headers=_auth(super_token),
                          json={"package_slug": "paid"})
        assert r2.status_code == 200

        # Update svc with buffer 15 — should now save
        r3 = requests.put(f"{API}/me/services/{svc_id}", headers=_auth(owner_tk),
                          json={"buffer_minutes": 20})
        assert r3.status_code == 200
        assert r3.json()["buffer_minutes"] == 20


# ---------------- Public site endpoints ----------------
class TestPublicSite:
    def test_site_settings(self):
        r = requests.get(f"{API}/site/settings")
        assert r.status_code == 200
        s = r.json()
        for k in ["brand_name", "hero_title", "hero_subtitle", "tagline", "primary_color", "featured_categories", "footer_text"]:
            assert k in s, f"missing {k}"

    def test_site_packages(self):
        r = requests.get(f"{API}/site/packages")
        assert r.status_code == 200
        pkgs = r.json()
        assert isinstance(pkgs, list)
        for p in pkgs:
            assert p["is_active"] is True

    def test_site_banners_homepage_top_empty_ok(self):
        r = requests.get(f"{API}/site/banners", params={"placement": "homepage_top"})
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# ---------------- Banners CRUD ----------------
class TestBannersCRUD:
    def test_create_toggle_delete_banner(self):
        super_token = getattr(pytest, "super_token", None) or _login(SUPER_EMAIL, SUPER_PWD)
        r = requests.post(f"{API}/admin/banners", headers=_auth(super_token), json={
            "title": "TEST Banner", "link_url": "https://example.com", "placement": "homepage_top",
            "target_audience": "all", "is_active": True, "sort_order": 0,
        })
        assert r.status_code == 200, r.text
        b = r.json()
        bid = b["id"]
        pytest.banner_id = bid

        # Public list should include it
        r2 = requests.get(f"{API}/site/banners", params={"placement": "homepage_top"})
        assert any(item["id"] == bid for item in r2.json())

        # Toggle off
        r3 = requests.put(f"{API}/admin/banners/{bid}", headers=_auth(super_token), json={"is_active": False})
        assert r3.status_code == 200 and r3.json()["is_active"] is False

        r4 = requests.get(f"{API}/site/banners", params={"placement": "homepage_top"})
        assert not any(item["id"] == bid for item in r4.json()), "inactive banner should not appear"

        # Re-activate
        requests.put(f"{API}/admin/banners/{bid}", headers=_auth(super_token), json={"is_active": True})

    def test_business_page_banner_audience_filter(self):
        super_token = pytest.super_token
        # Create a banner on business_page
        r = requests.post(f"{API}/admin/banners", headers=_auth(super_token), json={
            "title": "TEST BizBanner", "link_url": "", "placement": "business_page",
            "target_audience": "free_users", "is_active": True, "sort_order": 0,
        })
        assert r.status_code == 200
        bid = r.json()["id"]
        pytest.biz_banner_id = bid

        # Paid biz: should return [] because show_ads_on_business_page = False
        paid_slug = "acme-salon-spa"  # admin@reservepro.com seeded paid biz
        r2 = requests.get(f"{API}/site/banners", params={"placement": "business_page", "for_business_slug": paid_slug})
        assert r2.status_code == 200
        assert r2.json() == [], f"Paid biz should hide banners, got {r2.json()}"

        # Free biz: should return our banner
        free_tk, _ = _register(role="owner")
        free_name = f"FreeBiz-{uuid.uuid4().hex[:6]}"
        rb = requests.post(f"{API}/me/business", headers=_auth(free_tk),
                           json={"name": free_name, "description": "x", "category": "Other", "city": "NYC"})
        assert rb.status_code == 200
        free_slug = rb.json()["slug"]
        r3 = requests.get(f"{API}/site/banners", params={"placement": "business_page", "for_business_slug": free_slug})
        assert r3.status_code == 200
        assert any(item["id"] == bid for item in r3.json()), f"Free biz should see banner, got {r3.json()}"

    def test_delete_banner(self):
        super_token = pytest.super_token
        r = requests.delete(f"{API}/admin/banners/{pytest.banner_id}", headers=_auth(super_token))
        assert r.status_code == 200
        r2 = requests.delete(f"{API}/admin/banners/{pytest.biz_banner_id}", headers=_auth(super_token))
        assert r2.status_code == 200


# ---------------- Site settings (admin) ----------------
class TestAdminSiteSettings:
    def test_get_and_put_settings(self):
        super_token = getattr(pytest, "super_token", None) or _login(SUPER_EMAIL, SUPER_PWD)
        r = requests.get(f"{API}/admin/settings", headers=_auth(super_token))
        assert r.status_code == 200
        original_title = r.json().get("hero_title", "")
        new_title = f"TEST Hero {uuid.uuid4().hex[:6]}"
        r2 = requests.put(f"{API}/admin/settings", headers=_auth(super_token), json={"hero_title": new_title})
        assert r2.status_code == 200
        assert r2.json()["hero_title"] == new_title
        # Public reflects update
        r3 = requests.get(f"{API}/site/settings")
        assert r3.json()["hero_title"] == new_title
        # Restore
        requests.put(f"{API}/admin/settings", headers=_auth(super_token), json={"hero_title": original_title or "Find local pros. Book in seconds."})


# ---------------- Admin user management ----------------
class TestAdminUserManagement:
    def test_update_perms_and_delete(self):
        super_token = getattr(pytest, "super_token", None) or _login(SUPER_EMAIL, SUPER_PWD)
        admin_id = getattr(pytest, "restricted_admin_id", None)
        assert admin_id
        r = requests.put(f"{API}/admin/admins/{admin_id}/permissions", headers=_auth(super_token),
                         json={"permissions": ["manage_banners", "manage_settings"]})
        assert r.status_code == 200

        # Reject invalid permission
        r2 = requests.put(f"{API}/admin/admins/{admin_id}/permissions", headers=_auth(super_token),
                          json={"permissions": ["bogus_perm"]})
        assert r2.status_code == 400

        # Delete
        r3 = requests.delete(f"{API}/admin/admins/{admin_id}", headers=_auth(super_token))
        assert r3.status_code == 200


# ---------------- Business package override + stats ----------------
class TestBusinessOverrideAndStats:
    def test_override_business_to_paid(self):
        super_token = getattr(pytest, "super_token", None) or _login(SUPER_EMAIL, SUPER_PWD)
        # Pick a fresh free owner with a business
        owner_tk, _ = _register(role="owner")
        biz_name = f"OvrBiz-{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{API}/me/business", headers=_auth(owner_tk),
                          json={"name": biz_name, "description": "x", "category": "Other", "city": "NYC"})
        assert r.status_code == 200
        slug = r.json()["slug"]
        r2 = requests.put(f"{API}/admin/businesses/{slug}/package", headers=_auth(super_token), json={"package_slug": "paid"})
        assert r2.status_code == 200
        me = requests.get(f"{API}/auth/me", headers=_auth(owner_tk)).json()
        assert me["plan"] == "paid"
        # NOTE: backend stores package_slug in DB but UserOut model does not expose it via /auth/me.
        # Verify by re-logging in and via admin/users instead.
        admins_list = requests.get(f"{API}/admin/users", headers=_auth(super_token)).json()
        target = next((u for u in admins_list if u.get("email") == me["email"]), None)
        assert target is not None
        assert target.get("package_slug") == "paid"

    def test_admin_stats(self):
        super_token = pytest.super_token
        r = requests.get(f"{API}/admin/stats", headers=_auth(super_token))
        assert r.status_code == 200
        s = r.json()
        for k in ["total_users", "owners", "customers", "admins", "businesses", "bookings", "paid_owners"]:
            assert k in s, f"stats missing {k}"
            assert isinstance(s[k], int)
        assert s["admins"] >= 1  # super admin counted


# ---------------- Regression: booking flow ----------------
class TestBookingRegression:
    def test_full_booking_flow(self):
        # Browse seeded paid business and create a booking
        r = requests.get(f"{API}/marketplace/businesses/acme-salon-spa")
        assert r.status_code == 200
        data = r.json()
        services = data.get("services", [])
        if not services:
            pytest.skip("Seed biz has no services")
        svc = services[0]
        # Find a date that should have slots within next 14 days
        biz_slug = "acme-salon-spa"
        slot = None
        for w in range(14):
            d = (datetime.utcnow().date() + timedelta(days=w + 1)).isoformat()
            rs = requests.get(f"{API}/marketplace/businesses/{biz_slug}/available-slots",
                              params={"date": d, "service_id": svc["id"]})
            if rs.status_code == 200:
                slots = rs.json().get("slots", [])
                if slots:
                    slot = (d, slots[0])
                    break
        if not slot:
            pytest.skip("No availability in next 14 days")
        d, time_str = slot
        rb = requests.post(f"{API}/bookings", json={
            "business_slug": biz_slug, "service_id": svc["id"], "date": d, "start_time": time_str,
            "guest_name": "TEST Guest", "guest_email": f"TEST_{uuid.uuid4().hex[:6]}@ex.com",
            "guest_phone": "1234567890",
        })
        assert rb.status_code == 200, rb.text
        token = rb.json()["manage_token"]
        # Manage: get
        rg = requests.get(f"{API}/bookings/manage/{token}")
        assert rg.status_code == 200
        # Cancel
        rc = requests.post(f"{API}/bookings/manage/{token}/cancel")
        assert rc.status_code == 200
