"""Tests for forgot-password / reset-password flow (Phase B-3)."""
import os
import secrets
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://reserve-pro-27.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

OWNER_EMAIL = "admin@reservepro.com"
OWNER_PASSWORD = "admin123456"


def _register_user(email: str, password: str = "pass1234", name: str = "TEST User", role: str = "customer"):
    r = requests.post(f"{API}/auth/register", json={"name": name, "email": email, "password": password, "role": role})
    return r


def _find_reset_token_for(email: str):
    """Find the latest /reset-password/<token> in mock-emails for given email."""
    r = requests.get(f"{API}/mock-emails")
    if r.status_code != 200:
        return None
    target = email.lower()
    for em in r.json():  # already sorted desc by sent_at
        if (em.get("to") or "").lower() == target and "reset-password" in (em.get("body") or ""):
            body = em["body"]
            # body has "/reset-password/<token>"
            idx = body.find("/reset-password/")
            if idx < 0:
                continue
            tail = body[idx + len("/reset-password/"):].strip()
            # token is until whitespace/newline
            tok = tail.split()[0] if tail else ""
            if tok:
                return tok
    return None


# ----- Forgot Password -----

class TestForgotPassword:
    def test_forgot_nonexistent_email_returns_ok(self):
        r = requests.post(f"{API}/auth/forgot-password", json={"email": f"TEST_nobody_{secrets.token_hex(4)}@example.com"})
        assert r.status_code == 200
        data = r.json()
        assert data.get("ok") is True
        assert "message" in data

    def test_forgot_existing_local_user_creates_email(self):
        email = f"TEST_forgot_{secrets.token_hex(4)}@example.com"
        reg = _register_user(email)
        assert reg.status_code == 200, reg.text
        r = requests.post(f"{API}/auth/forgot-password", json={"email": email})
        assert r.status_code == 200
        assert r.json().get("ok") is True
        token = _find_reset_token_for(email)
        assert token, "Expected reset token in mock-emails"

    def test_forgot_admin_user_does_not_reveal(self):
        # endpoint always returns 200 - no enumeration
        r = requests.post(f"{API}/auth/forgot-password", json={"email": OWNER_EMAIL})
        assert r.status_code == 200
        assert r.json().get("ok") is True

    def test_forgot_invalid_email_format_422(self):
        r = requests.post(f"{API}/auth/forgot-password", json={"email": "not-an-email"})
        assert r.status_code == 422


# ----- Preview Token -----

class TestPreviewResetToken:
    def test_preview_invalid_token_404(self):
        r = requests.get(f"{API}/auth/reset-password/totally-bogus-token-xyz")
        assert r.status_code == 404

    def test_preview_valid_token_returns_email(self):
        email = f"TEST_preview_{secrets.token_hex(4)}@example.com"
        _register_user(email)
        requests.post(f"{API}/auth/forgot-password", json={"email": email})
        token = _find_reset_token_for(email)
        assert token
        r = requests.get(f"{API}/auth/reset-password/{token}")
        assert r.status_code == 200
        assert r.json().get("email") == email.lower()


# ----- Reset Password -----

class TestResetPassword:
    def test_reset_password_short_returns_422(self):
        email = f"TEST_short_{secrets.token_hex(4)}@example.com"
        _register_user(email)
        requests.post(f"{API}/auth/forgot-password", json={"email": email})
        token = _find_reset_token_for(email)
        r = requests.post(f"{API}/auth/reset-password", json={"token": token, "password": "abc"})
        assert r.status_code == 422

    def test_reset_invalid_token_returns_404(self):
        r = requests.post(f"{API}/auth/reset-password", json={"token": "invalid-token-zzz", "password": "newpass1"})
        assert r.status_code == 404

    def test_reset_success_autologin_and_login_works(self):
        email = f"TEST_reset_{secrets.token_hex(4)}@example.com"
        old_password = "oldpass1"
        new_password = "newpass99"
        _register_user(email, password=old_password)
        requests.post(f"{API}/auth/forgot-password", json={"email": email})
        token = _find_reset_token_for(email)
        assert token

        # Reset password
        r = requests.post(f"{API}/auth/reset-password", json={"token": token, "password": new_password})
        assert r.status_code == 200, r.text
        body = r.json()
        assert "user" in body and "token" in body
        assert body["user"]["email"] == email.lower()
        assert isinstance(body["token"], str) and len(body["token"]) > 0

        # Old password should now fail
        old_login = requests.post(f"{API}/auth/login", json={"email": email, "password": old_password})
        assert old_login.status_code == 401

        # New password should work
        new_login = requests.post(f"{API}/auth/login", json={"email": email, "password": new_password})
        assert new_login.status_code == 200
        assert new_login.json()["user"]["email"] == email.lower()

    def test_reuse_token_returns_404(self):
        email = f"TEST_reuse_{secrets.token_hex(4)}@example.com"
        _register_user(email)
        requests.post(f"{API}/auth/forgot-password", json={"email": email})
        token = _find_reset_token_for(email)
        # first use - success
        r1 = requests.post(f"{API}/auth/reset-password", json={"token": token, "password": "freshpass1"})
        assert r1.status_code == 200
        # second use - 404
        r2 = requests.post(f"{API}/auth/reset-password", json={"token": token, "password": "anotherpass1"})
        assert r2.status_code == 404


# ----- Regression sanity -----

class TestRegression:
    def test_auth_login_owner_still_works(self):
        r = requests.post(f"{API}/auth/login", json={"email": OWNER_EMAIL, "password": OWNER_PASSWORD})
        assert r.status_code == 200
        assert r.json()["user"]["email"] == OWNER_EMAIL

    def test_marketplace_businesses_listing(self):
        r = requests.get(f"{API}/marketplace/businesses")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_site_settings_public(self):
        r = requests.get(f"{API}/site/settings")
        assert r.status_code == 200

    def test_packages_public(self):
        r = requests.get(f"{API}/site/packages")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_mock_emails_endpoint(self):
        r = requests.get(f"{API}/mock-emails")
        assert r.status_code == 200
        assert isinstance(r.json(), list)
