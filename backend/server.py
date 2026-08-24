"""ReservePro - Booking marketplace backend.

Single-file FastAPI app with:
- JWT email+password auth and Emergent Google social auth (unified user records)
- Business profiles (owners), services catalog, weekly availability + buffer time
- Public marketplace, guest bookings, cancel & reschedule via manage tokens
- Free/Paid plan tiering with monthly limits (mocked Stripe upgrade)
- Profile photo upload via Emergent Object Storage
"""
from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import re
import io
import math
import asyncio
import base64
from zoneinfo import ZoneInfo
import uuid
import json
import logging
import secrets
import calendar
from datetime import datetime, timezone, timedelta, date as _date

import bcrypt
import jwt
import requests
import stripe
import resend
from fastapi import (
    FastAPI,
    APIRouter,
    HTTPException,
    Request,
    Response,
    Depends,
    UploadFile,
    File,
    Header,
    Query,
)
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from typing import List, Optional, Literal

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
APP_NAME = os.environ.get("APP_NAME", "reservepro")
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"
EMERGENT_AUTH_SESSION_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = 60 * 24 * 7  # 7 days for simplicity (no refresh complexity)
FREE_PLAN_LIMIT_SERVICES = 10
FREE_PLAN_LIMIT_BOOKINGS_PER_MONTH = 10

CATEGORIES = [
    "Beauty & Wellness",
    "Health & Medical",
    "Fitness & Sports",
    "Education & Tutoring",
    "Consulting & Coaching",
    "Home Services",
    "Professional Services",
    "Other",
]

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="ReservePro API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("reservepro")

# ---------------------------------------------------------------------------
# Object storage helper
# ---------------------------------------------------------------------------
_storage_key: Optional[str] = None


def init_storage() -> Optional[str]:
    global _storage_key
    if _storage_key:
        return _storage_key
    if not EMERGENT_LLM_KEY:
        return None
    try:
        resp = requests.post(
            f"{STORAGE_URL}/init",
            json={"emergent_key": EMERGENT_LLM_KEY},
            timeout=30,
        )
        resp.raise_for_status()
        _storage_key = resp.json()["storage_key"]
        return _storage_key
    except Exception as e:
        logger.error(f"Storage init failed: {e}")
        return None


def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    if not key:
        raise HTTPException(status_code=503, detail="Storage not available")
    resp = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data,
        timeout=120,
    )
    if resp.status_code == 403:
        # key expired - retry once
        global _storage_key
        _storage_key = None
        key = init_storage()
        resp = requests.put(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": key, "Content-Type": content_type},
            data=data,
            timeout=120,
        )
    resp.raise_for_status()
    return resp.json()


def get_object(path: str):
    key = init_storage()
    if not key:
        raise HTTPException(status_code=503, detail="Storage not available")
    resp = requests.get(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key},
        timeout=60,
    )
    if resp.status_code == 403:
        global _storage_key
        _storage_key = None
        key = init_storage()
        resp = requests.get(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": key},
            timeout=60,
        )
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": now_utc() + timedelta(minutes=ACCESS_TOKEN_MINUTES),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def slugify(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^\w\s-]", "", text)
    text = re.sub(r"[-\s]+", "-", text)
    return text or "biz"


def to_min(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def from_min(m: int) -> str:
    return f"{m // 60:02d}:{m % 60:02d}"


def month_key(dt: datetime) -> str:
    return f"{dt.year}-{dt.month:02d}"


# ---------------------------------------------------------------------------
# Auth dependency
# ---------------------------------------------------------------------------
async def _resolve_user(token: Optional[str]) -> Optional[dict]:
    if not token:
        return None
    # First check session_token (Emergent Google) collection
    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if sess:
        expires_at = sess.get("expires_at")
        if isinstance(expires_at, str):
            expires_at = datetime.fromisoformat(expires_at)
        if expires_at and expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at and expires_at < now_utc():
            return None
        user = await db.users.find_one({"user_id": sess["user_id"]}, {"_id": 0, "password_hash": 0})
        return user
    # Otherwise try JWT
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            return None
        user = await db.users.find_one({"user_id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        return user
    except jwt.PyJWTError:
        return None


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("session_token") or request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    user = await _resolve_user(token)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


async def get_optional_user(request: Request) -> Optional[dict]:
    token = request.cookies.get("session_token") or request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    return await _resolve_user(token)


def require_owner(user: dict):
    if user.get("role") != "owner":
        raise HTTPException(status_code=403, detail="Owner role required")


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
class RegisterIn(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=6)
    role: Literal["owner", "customer"] = "customer"


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class GoogleSessionIn(BaseModel):
    session_id: str
    role: Optional[Literal["owner", "customer"]] = None  # only used at first login


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str
    password: str = Field(min_length=6)



class UserOut(BaseModel):
    user_id: str
    email: str
    name: str
    role: str
    picture: Optional[str] = None
    plan: str = "free"
    package_slug: str = "free"
    permissions: List[str] = Field(default_factory=list)
    auth_provider: str = "local"
    has_business: bool = False
    business_slug: Optional[str] = None
    memberships: List[dict] = Field(default_factory=list)


class AvailabilitySlot(BaseModel):
    day_of_week: int  # 0=Mon .. 6=Sun
    start_time: str  # "09:00"
    end_time: str  # "17:00"


class BusinessIn(BaseModel):
    name: str
    description: Optional[str] = ""
    category: str = "Other"
    timezone: str = "UTC"
    location: Optional[str] = ""


class BusinessUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    timezone: Optional[str] = None
    location: Optional[str] = None
    availability: Optional[List[AvailabilitySlot]] = None


class BusinessOut(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    owner_id: str
    name: str
    slug: str
    description: str = ""
    category: str = "Other"
    timezone: str = "UTC"
    location: str = ""
    photo_url: Optional[str] = None
    availability: List[AvailabilitySlot] = []
    plan: str = "free"
    custom_branding: bool = False
    created_at: str


class ServiceIn(BaseModel):
    name: str
    description: Optional[str] = ""
    duration_minutes: int = 30
    price_cents: int = 0
    currency: str = "USD"
    category: Optional[str] = ""
    buffer_minutes: int = 0
    is_active: bool = True
    price_visible: bool = True
    staff_ids: List[str] = Field(default_factory=list)


class ServiceUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    duration_minutes: Optional[int] = None
    price_cents: Optional[int] = None
    currency: Optional[str] = None
    category: Optional[str] = None
    buffer_minutes: Optional[int] = None
    is_active: Optional[bool] = None
    price_visible: Optional[bool] = None
    staff_ids: Optional[List[str]] = None


class ServiceOut(BaseModel):
    id: str
    business_id: str
    name: str
    description: str = ""
    duration_minutes: int
    price_cents: int
    currency: str
    category: str = ""
    buffer_minutes: int = 0
    is_active: bool = True
    price_visible: bool = True
    staff_ids: List[str] = []
    created_at: str


class BookingIn(BaseModel):
    business_slug: str
    service_id: str
    date: str  # "YYYY-MM-DD"
    start_time: str  # "HH:MM"
    guest_name: str
    guest_email: EmailStr
    guest_phone: Optional[str] = ""
    notes: Optional[str] = ""
    staff_id: Optional[str] = None
    viewer_timezone: Optional[str] = None  # informational


class RescheduleIn(BaseModel):
    date: str
    start_time: str


class BookingOut(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    business_id: str
    business_name: str
    business_slug: str
    service_id: str
    service_name: str
    duration_minutes: int
    price_cents: int
    currency: str
    date: str
    start_time: str
    end_time: str
    guest_name: str
    guest_email: str
    guest_phone: str = ""
    notes: str = ""
    status: str
    manage_token: Optional[str] = None
    created_at: str


# ---------------------------------------------------------------------------
# Startup
# ---------------------------------------------------------------------------
@app.on_event("startup")
async def startup_event():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.businesses.create_index("slug", unique=True)
    await db.businesses.create_index("owner_id", unique=True)
    await db.services.create_index("business_id")
    await db.bookings.create_index("business_id")
    await db.bookings.create_index("manage_token", unique=True, sparse=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.packages.create_index("slug", unique=True)
    await db.banners.create_index("placement")
    await db.site_settings.create_index("id", unique=True)
    await db.staff.create_index("business_id")
    await db.password_resets.create_index("token", unique=True)
    await db.reviews.create_index("business_id")
    await db.reviews.create_index("booking_id", unique=True)
    await db.payment_transactions.create_index("session_id", unique=True)

    # Seed default packages and site settings first
    await seed_packages()
    await seed_site_settings()
    await seed_super_admin()

    # Seed admin/demo owner
    admin_email = os.environ.get("ADMIN_EMAIL")
    admin_password = os.environ.get("ADMIN_PASSWORD")
    if admin_email and admin_password:
        existing = await db.users.find_one({"email": admin_email})
        if not existing:
            await db.users.insert_one(
                {
                    "user_id": f"user_{uuid.uuid4().hex[:12]}",
                    "email": admin_email,
                    "password_hash": hash_password(admin_password),
                    "name": "Admin Demo",
                    "role": "owner",
                    "auth_provider": "local",
                    "plan": "paid",
                    "created_at": now_utc().isoformat(),
                }
            )
        else:
            if not verify_password(admin_password, existing.get("password_hash", "")):
                await db.users.update_one(
                    {"email": admin_email},
                    {"$set": {"password_hash": hash_password(admin_password)}},
                )

    init_storage()
    asyncio.create_task(backfill_business_coords())
    logger.info("Startup complete")


@app.on_event("shutdown")
async def shutdown_event():
    client.close()


# ---------------------------------------------------------------------------
# Email (Resend) + calendar invites
# ---------------------------------------------------------------------------
resend.api_key = os.environ.get("RESEND_API_KEY")
SENDER_EMAIL = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "")


URL_RE = re.compile(r"(https?://[^\s]+)")
LINK_TPL = r'<a href="\1" style="color:#059669;">\1</a>'


def _email_html(subject: str, body: str) -> str:
    lines = "".join(
        f'<p style="margin:0 0 12px 0;">{URL_RE.sub(LINK_TPL, ln)}</p>' if ln.strip() else "<br/>"
        for ln in body.split("\n")
    )
    return f"""<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 0;">
<tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;font-family:Georgia,serif;">
<tr><td style="background:#059669;padding:18px 28px;"><span style="color:#ffffff;font-size:20px;font-weight:bold;">ReservePro</span></td></tr>
<tr><td style="padding:28px;font-family:Arial,sans-serif;color:#27272a;font-size:14px;line-height:1.6;">
<h2 style="margin:0 0 16px 0;font-size:18px;color:#18181b;">{subject}</h2>
{lines}
</td></tr>
<tr><td style="padding:16px 28px;background:#fafafa;font-family:Arial,sans-serif;font-size:11px;color:#a1a1aa;">Sent by ReservePro — the booking marketplace.</td></tr>
</table>
</td></tr></table>"""


async def send_email(to: str, subject: str, body: str, attachments: Optional[list] = None):
    """Log the email, then deliver via Resend (best-effort, never raises)."""
    doc = {
        "id": str(uuid.uuid4()),
        "to": to,
        "subject": subject,
        "body": body,
        "sent_at": now_utc().isoformat(),
        "delivery": "pending",
    }
    await db.mock_emails.insert_one(doc)
    if not resend.api_key:
        return
    params = {"from": SENDER_EMAIL, "to": [to], "subject": subject, "html": _email_html(subject, body)}
    if attachments:
        params["attachments"] = attachments
    try:
        result = await asyncio.to_thread(resend.Emails.send, params)
        await db.mock_emails.update_one({"id": doc["id"]}, {"$set": {"delivery": "sent", "resend_id": result.get("id")}})
        logger.info(f"[EMAIL SENT] to={to} subj={subject}")
    except Exception as e:
        await db.mock_emails.update_one({"id": doc["id"]}, {"$set": {"delivery": "failed", "error": str(e)}})
        logger.warning(f"[EMAIL FAILED] to={to} subj={subject}: {e}")


async def mock_email(to: str, subject: str, body: str, attachments: Optional[list] = None):
    await send_email(to, subject, body, attachments)


def build_booking_ics(b: dict) -> str:
    tz_name = b.get("viewer_timezone") or "UTC"
    try:
        tz = ZoneInfo(tz_name)
    except Exception:
        tz = timezone.utc
    start = datetime.strptime(f"{b['date']} {b['start_time']}", "%Y-%m-%d %H:%M").replace(tzinfo=tz).astimezone(timezone.utc)
    end = datetime.strptime(f"{b['date']} {b['end_time']}", "%Y-%m-%d %H:%M").replace(tzinfo=tz).astimezone(timezone.utc)
    fmt = "%Y%m%dT%H%M%SZ"
    manage_url = f"{FRONTEND_URL}/booking/{b['manage_token']}" if FRONTEND_URL else ""
    return "\r\n".join([
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//ReservePro//Booking//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        f"UID:{b['id']}@reservepro",
        f"DTSTAMP:{now_utc().strftime(fmt)}",
        f"DTSTART:{start.strftime(fmt)}",
        f"DTEND:{end.strftime(fmt)}",
        f"SUMMARY:{b['service_name']} at {b['business_name']}",
        f"DESCRIPTION:Booking for {b.get('guest_name','')}. Manage: {manage_url}",
        f"URL:{manage_url}",
        "STATUS:CONFIRMED",
        "END:VEVENT",
        "END:VCALENDAR",
    ])


def ics_attachment(b: dict) -> list:
    ics = build_booking_ics(b)
    return [{"filename": "booking.ics", "content": base64.b64encode(ics.encode()).decode()}]


# ---------------------------------------------------------------------------
# User serialization
# ---------------------------------------------------------------------------
async def serialize_user(user: dict) -> UserOut:
    biz = await db.businesses.find_one({"owner_id": user["user_id"]}, {"_id": 0, "slug": 1})
    pkg_slug = user.get("package_slug") or user.get("plan") or "free"
    # Staff memberships (linked by user_id, active only)
    memberships = []
    members = await db.staff.find(
        {"user_id": user["user_id"], "is_active": True}, {"_id": 0}
    ).to_list(50)
    for m in members:
        b = await db.businesses.find_one({"id": m["business_id"]}, {"_id": 0, "slug": 1, "name": 1})
        if b:
            memberships.append({
                "business_id": m["business_id"],
                "business_slug": b["slug"],
                "business_name": b["name"],
                "role": m["role"],
                "position": m.get("position", ""),
            })
    return UserOut(
        user_id=user["user_id"],
        email=user["email"],
        name=user.get("name", ""),
        role=user.get("role", "customer"),
        picture=user.get("picture"),
        plan=user.get("plan", "free"),
        package_slug=pkg_slug,
        permissions=user.get("permissions", []) if user.get("role") in ("admin", "super_admin") else [],
        auth_provider=user.get("auth_provider", "local"),
        has_business=bool(biz),
        business_slug=biz["slug"] if biz else None,
        memberships=memberships,
    )


async def resolve_business_for_user(user: dict):
    """Returns (business_doc, role_str) for the user's active business context.
    Owner first, then active staff membership."""
    biz = await db.businesses.find_one({"owner_id": user["user_id"]}, {"_id": 0})
    if biz:
        return biz, "owner"
    member = await db.staff.find_one(
        {"user_id": user["user_id"], "is_active": True}, {"_id": 0}
    )
    if member:
        b = await db.businesses.find_one({"id": member["business_id"]}, {"_id": 0})
        if b:
            return b, member["role"]
    return None, None


def role_can_write(role: Optional[str]) -> bool:
    return role in ("owner", "manager")


def require_write_role(role: Optional[str]):
    if not role_can_write(role):
        raise HTTPException(status_code=403, detail="Read-only access — manager or owner role required")


def set_auth_cookie(response: Response, token: str, max_age_seconds: int):
    response.set_cookie(
        key="session_token",
        value=token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=max_age_seconds,
        path="/",
    )


# ---------------------------------------------------------------------------
# AUTH ROUTES
# ---------------------------------------------------------------------------
@api.post("/auth/register")
async def auth_register(input: RegisterIn, response: Response):
    email = input.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    doc = {
        "user_id": user_id,
        "email": email,
        "name": input.name.strip(),
        "password_hash": hash_password(input.password),
        "role": input.role,
        "auth_provider": "local",
        "plan": "free",
        "package_slug": "free",
        "created_at": now_utc().isoformat(),
    }
    await db.users.insert_one(doc)
    token = create_access_token(user_id, email)
    set_auth_cookie(response, token, ACCESS_TOKEN_MINUTES * 60)
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
    return {"user": (await serialize_user(user)).model_dump(), "token": token}


@api.post("/auth/login")
async def auth_login(input: LoginIn, response: Response):
    email = input.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not user.get("password_hash"):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not verify_password(input.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["user_id"], email)
    set_auth_cookie(response, token, ACCESS_TOKEN_MINUTES * 60)
    user.pop("_id", None)
    user.pop("password_hash", None)
    return {"user": (await serialize_user(user)).model_dump(), "token": token}


@api.post("/auth/logout")
async def auth_logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/")
    response.delete_cookie("access_token", path="/")
    return {"ok": True}


@api.get("/auth/me")
async def auth_me(user: dict = Depends(get_current_user)):
    return (await serialize_user(user)).model_dump()


@api.post("/auth/forgot-password")
async def forgot_password(input: ForgotPasswordIn):
    email = input.email.lower().strip()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    # Always respond ok to avoid user-enumeration; only generate token if user exists & has password auth
    if user and user.get("auth_provider", "local") == "local":
        token = secrets.token_urlsafe(24)
        expires = (now_utc() + timedelta(hours=2)).isoformat()
        await db.password_resets.insert_one({
            "token": token,
            "user_id": user["user_id"],
            "email": email,
            "expires_at": expires,
            "used": False,
            "created_at": now_utc().isoformat(),
        })
        await mock_email(
            to=email,
            subject="Reset your ReservePro password",
            body=f"Hi {user.get('name','there')},\n\nClick the link to reset your password (expires in 2 hours):\n{FRONTEND_URL}/reset-password/{token}",
        )
    return {"ok": True, "message": "If an account exists, a reset email has been sent."}


@api.get("/auth/reset-password/{token}")
async def preview_reset(token: str):
    rec = await db.password_resets.find_one({"token": token}, {"_id": 0})
    if not rec or rec.get("used"):
        raise HTTPException(status_code=404, detail="Invalid or used reset link")
    expires = rec.get("expires_at")
    if expires:
        try:
            exp = datetime.fromisoformat(expires)
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if exp < now_utc():
                raise HTTPException(status_code=410, detail="Reset link expired")
        except ValueError:
            pass
    return {"email": rec["email"]}


@api.post("/auth/reset-password")
async def reset_password(input: ResetPasswordIn, response: Response):
    rec = await db.password_resets.find_one({"token": input.token}, {"_id": 0})
    if not rec or rec.get("used"):
        raise HTTPException(status_code=404, detail="Invalid or used reset link")
    expires = rec.get("expires_at")
    if expires:
        try:
            exp = datetime.fromisoformat(expires)
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if exp < now_utc():
                raise HTTPException(status_code=410, detail="Reset link expired")
        except ValueError:
            pass
    user = await db.users.find_one({"user_id": rec["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    await db.users.update_one(
        {"user_id": user["user_id"]},
        {"$set": {"password_hash": hash_password(input.password), "auth_provider": "local"}},
    )
    await db.password_resets.update_one({"token": input.token}, {"$set": {"used": True, "used_at": now_utc().isoformat()}})
    # Auto-login
    token = create_access_token(user["user_id"], user["email"])
    set_auth_cookie(response, token, ACCESS_TOKEN_MINUTES * 60)
    user_after = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0, "password_hash": 0})
    return {"user": (await serialize_user(user_after)).model_dump(), "token": token}


@api.post("/auth/google/session")
async def auth_google_session(input: GoogleSessionIn, response: Response):
    try:
        r = requests.get(
            EMERGENT_AUTH_SESSION_URL,
            headers={"X-Session-ID": input.session_id},
            timeout=30,
        )
        r.raise_for_status()
        data = r.json()
    except Exception as e:
        logger.error(f"Google session exchange failed: {e}")
        raise HTTPException(status_code=401, detail="Invalid Google session")

    email = (data.get("email") or "").lower().strip()
    if not email:
        raise HTTPException(status_code=400, detail="Email missing from Google response")

    user = await db.users.find_one({"email": email})
    if not user:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        doc = {
            "user_id": user_id,
            "email": email,
            "name": data.get("name", email.split("@")[0]),
            "picture": data.get("picture"),
            "role": input.role or "customer",
            "auth_provider": "google",
            "plan": "free",
            "created_at": now_utc().isoformat(),
        }
        await db.users.insert_one(doc)
    else:
        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$set": {"name": data.get("name", user.get("name")), "picture": data.get("picture")}},
        )

    session_token = data["session_token"]
    user_after = await db.users.find_one({"email": email}, {"_id": 0, "password_hash": 0})
    expires_at = now_utc() + timedelta(days=7)
    await db.user_sessions.update_one(
        {"session_token": session_token},
        {
            "$set": {
                "user_id": user_after["user_id"],
                "session_token": session_token,
                "expires_at": expires_at.isoformat(),
                "created_at": now_utc().isoformat(),
            }
        },
        upsert=True,
    )
    set_auth_cookie(response, session_token, 7 * 24 * 3600)
    return {"user": (await serialize_user(user_after)).model_dump(), "token": session_token}


# ---------------------------------------------------------------------------
# GEOCODING (Nominatim / OpenStreetMap — free, no key)
# ---------------------------------------------------------------------------
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
GEO_HEADERS = {"User-Agent": "ReservePro/1.0 (booking marketplace)"}


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


async def geocode_location(location: str) -> Optional[dict]:
    location = (location or "").strip()
    if not location:
        return None
    key = location.lower()
    cached = await db.geocode_cache.find_one({"key": key}, {"_id": 0})
    if cached:
        return cached.get("coords")
    coords = None
    try:
        resp = await asyncio.to_thread(
            requests.get,
            NOMINATIM_URL,
            params={"q": location, "format": "json", "limit": 1},
            headers=GEO_HEADERS,
            timeout=8,
        )
        data = resp.json()
        if data:
            coords = {"lat": float(data[0]["lat"]), "lng": float(data[0]["lon"])}
    except Exception as e:
        logger.warning(f"Geocode failed for '{location}': {e}")
        return None
    await db.geocode_cache.update_one(
        {"key": key},
        {"$set": {"key": key, "coords": coords, "geocoded_at": now_utc().isoformat()}},
        upsert=True,
    )
    return coords


async def backfill_business_coords():
    cursor = db.businesses.find(
        {"location": {"$nin": ["", None]}, "lat": {"$exists": False}}, {"_id": 0, "id": 1, "location": 1}
    )
    async for b in cursor:
        coords = await geocode_location(b["location"])
        await db.businesses.update_one(
            {"id": b["id"]},
            {"$set": {"lat": coords["lat"] if coords else None, "lng": coords["lng"] if coords else None}},
        )
        await asyncio.sleep(1.1)  # Nominatim rate limit


# ---------------------------------------------------------------------------
# BUSINESS (OWNER) ROUTES
# ---------------------------------------------------------------------------
async def get_owner_business(user_id: str) -> Optional[dict]:
    return await db.businesses.find_one({"owner_id": user_id}, {"_id": 0})


def _business_to_out(biz: dict) -> dict:
    biz.pop("_id", None)
    biz.setdefault("availability", [])
    biz.setdefault("photo_path", None)
    biz.setdefault("lat", None)
    biz.setdefault("lng", None)
    fu = biz.get("featured_until")
    biz["is_featured"] = bool(biz.get("is_featured")) and bool(fu) and fu > now_utc().isoformat()
    biz.setdefault("featured_until", None)
    biz["photo_url"] = (
        f"/api/files/{biz['photo_path']}" if biz.get("photo_path") else None
    )
    return biz


@api.get("/me/business")
async def get_my_business(user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    if not biz:
        return None
    out = _business_to_out(biz)
    out["my_role"] = role
    return out


@api.post("/me/business")
async def create_my_business(input: BusinessIn, user: dict = Depends(get_current_user)):
    require_owner(user)
    existing = await get_owner_business(user["user_id"])
    if existing:
        raise HTTPException(status_code=400, detail="Business already exists")
    base_slug = slugify(input.name) or f"biz-{user['user_id'][-6:]}"
    slug = base_slug
    suffix = 1
    while await db.businesses.find_one({"slug": slug}, {"_id": 0}):
        suffix += 1
        slug = f"{base_slug}-{suffix}"
    biz_id = f"biz_{uuid.uuid4().hex[:12]}"
    doc = {
        "id": biz_id,
        "owner_id": user["user_id"],
        "name": input.name.strip(),
        "slug": slug,
        "description": input.description or "",
        "category": input.category,
        "timezone": input.timezone,
        "location": input.location or "",
        "photo_path": None,
        "availability": [
            {"day_of_week": d, "start_time": "09:00", "end_time": "17:00"}
            for d in range(0, 5)
        ],
        "plan": user.get("plan", "free"),
        "custom_branding": False,
        "created_at": now_utc().isoformat(),
    }
    coords = await geocode_location(input.location or "")
    doc["lat"] = coords["lat"] if coords else None
    doc["lng"] = coords["lng"] if coords else None
    await db.businesses.insert_one(doc)
    doc.pop("_id", None)
    return _business_to_out(doc)


@api.put("/me/business")
async def update_my_business(input: BusinessUpdate, user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found")
    require_write_role(role)
    update = {k: v for k, v in input.model_dump().items() if v is not None}
    if "availability" in update:
        update["availability"] = [s if isinstance(s, dict) else s.model_dump() for s in update["availability"]]
    if "location" in update and update["location"] != biz.get("location"):
        coords = await geocode_location(update["location"])
        update["lat"] = coords["lat"] if coords else None
        update["lng"] = coords["lng"] if coords else None
    if update:
        await db.businesses.update_one({"id": biz["id"]}, {"$set": update})
    biz = await db.businesses.find_one({"id": biz["id"]}, {"_id": 0})
    return _business_to_out(biz)


@api.post("/me/business/photo")
async def upload_business_photo(
    file: UploadFile = File(...), user: dict = Depends(get_current_user)
):
    require_owner(user)
    biz = await get_owner_business(user["user_id"])
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found")
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")
    data = await file.read()
    if len(data) > 6 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image too large (max 6MB)")
    ext = (file.filename.rsplit(".", 1)[-1] if "." in (file.filename or "") else "jpg").lower()
    if ext not in {"jpg", "jpeg", "png", "webp", "gif"}:
        ext = "jpg"
    path = f"{APP_NAME}/businesses/{biz['id']}/{uuid.uuid4().hex}.{ext}"
    result = put_object(path, data, file.content_type)
    await db.businesses.update_one({"id": biz["id"]}, {"$set": {"photo_path": result["path"]}})
    return {"photo_url": f"/api/files/{result['path']}", "path": result["path"]}


@api.get("/files/{path:path}")
async def serve_file(path: str):
    try:
        data, ctype = get_object(path)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=404, detail="File not found")
    return StreamingResponse(io.BytesIO(data), media_type=ctype)


# ---------------------------------------------------------------------------
# SERVICES (OWNER)
# ---------------------------------------------------------------------------
def _service_to_out(svc: dict) -> dict:
    svc.pop("_id", None)
    return svc


async def count_active_services(business_id: str) -> int:
    return await db.services.count_documents({"business_id": business_id, "is_active": True})


def _service_to_out_fill(svc: dict) -> dict:
    svc.pop("_id", None)
    if "price_visible" not in svc:
        svc["price_visible"] = True
    if "staff_ids" not in svc:
        svc["staff_ids"] = []
    return svc


@api.get("/me/services")
async def list_my_services(user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    if not biz:
        return []
    svcs = await db.services.find({"business_id": biz["id"]}, {"_id": 0}).sort("created_at", 1).to_list(200)
    return [_service_to_out_fill(s) for s in svcs]


@api.post("/me/services")
async def create_service(input: ServiceIn, user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    if not biz:
        if user.get("role") == "owner":
            raise HTTPException(status_code=400, detail="Create a business profile first")
        raise HTTPException(status_code=403, detail="Owner or business member only")
    require_write_role(role)
    # Use the owner's package for limits
    owner = await db.users.find_one({"user_id": biz["owner_id"]}, {"_id": 0}) or user
    pkg = await get_package_for_user(owner)
    max_services = pkg.get("max_services")
    if max_services is not None:
        count = await count_active_services(biz["id"])
        if count >= int(max_services):
            raise HTTPException(
                status_code=402,
                detail=f"{pkg['name']} plan limit reached ({max_services} services). Upgrade to add more.",
            )
    buffer_allowed = pkg.get("features", {}).get("buffer_time", False)
    svc_id = f"svc_{uuid.uuid4().hex[:12]}"
    doc = {
        "id": svc_id,
        "business_id": biz["id"],
        "name": input.name.strip(),
        "description": input.description or "",
        "duration_minutes": max(5, int(input.duration_minutes)),
        "price_cents": max(0, int(input.price_cents)),
        "currency": input.currency or "USD",
        "category": input.category or "",
        "buffer_minutes": max(0, int(input.buffer_minutes)) if buffer_allowed else 0,
        "is_active": input.is_active,
        "price_visible": bool(input.price_visible),
        "staff_ids": list(input.staff_ids or []),
        "created_at": now_utc().isoformat(),
    }
    await db.services.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/me/services/{service_id}")
async def update_service(service_id: str, input: ServiceUpdate, user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    require_write_role(role)
    svc = await db.services.find_one({"id": service_id, "business_id": biz["id"] if biz else ""}, {"_id": 0})
    if not svc:
        raise HTTPException(status_code=404, detail="Service not found")
    update = {k: v for k, v in input.model_dump().items() if v is not None}
    if "buffer_minutes" in update:
        owner = await db.users.find_one({"user_id": biz["owner_id"]}, {"_id": 0}) or user
        pkg = await get_package_for_user(owner)
        if not pkg.get("features", {}).get("buffer_time", False):
            update["buffer_minutes"] = 0
    if update:
        await db.services.update_one({"id": service_id}, {"$set": update})
    svc = await db.services.find_one({"id": service_id}, {"_id": 0})
    return svc


@api.delete("/me/services/{service_id}")
async def delete_service(service_id: str, user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    require_write_role(role)
    res = await db.services.delete_one({"id": service_id, "business_id": biz["id"] if biz else ""})
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Service not found")
    return {"ok": True}


# ---------------------------------------------------------------------------
# OWNER BOOKINGS + STATS
# ---------------------------------------------------------------------------
def _booking_to_out(b: dict) -> dict:
    b.pop("_id", None)
    return b


@api.get("/me/bookings")
async def list_my_bookings(user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    if not biz:
        return []
    bookings = await db.bookings.find({"business_id": biz["id"]}, {"_id": 0}).sort([("date", -1), ("start_time", -1)]).to_list(500)
    return bookings


@api.get("/me/stats")
async def my_stats(user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    # Plan/package data: use owner for stats. For member access, look up owner.
    owner = user
    if biz and biz["owner_id"] != user["user_id"]:
        owner = await db.users.find_one({"user_id": biz["owner_id"]}, {"_id": 0}) or user
    pkg = await get_package_for_user(owner)
    if not biz:
        return {
            "total_bookings": 0,
            "confirmed_bookings": 0,
            "cancelled_bookings": 0,
            "this_month_bookings": 0,
            "this_month_revenue_cents": 0,
            "active_services": 0,
            "plan": user.get("plan", "free"),
            "package_slug": pkg.get("slug", "free"),
            "package_name": pkg.get("name", "Free"),
            "package_features": pkg.get("features", {}),
            "limit_services": pkg.get("max_services"),
            "limit_bookings_per_month": pkg.get("max_bookings_per_month"),
        }
    mk = month_key(now_utc())
    bookings = await db.bookings.find({"business_id": biz["id"]}, {"_id": 0}).to_list(2000)
    total = len(bookings)
    confirmed = sum(1 for b in bookings if b["status"] == "confirmed")
    cancelled = sum(1 for b in bookings if b["status"] == "cancelled")
    this_month = [b for b in bookings if b["date"].startswith(mk)]
    this_month_count = len(this_month)
    this_month_revenue = sum(b.get("price_cents", 0) for b in this_month if b["status"] == "confirmed")
    active_services = await count_active_services(biz["id"])
    return {
        "total_bookings": total,
        "confirmed_bookings": confirmed,
        "cancelled_bookings": cancelled,
        "this_month_bookings": this_month_count,
        "this_month_revenue_cents": this_month_revenue,
        "active_services": active_services,
        "plan": user.get("plan", "free"),
        "package_slug": pkg.get("slug", "free"),
        "package_name": pkg.get("name", "Free"),
        "package_features": pkg.get("features", {}),
        "limit_services": pkg.get("max_services"),
        "limit_bookings_per_month": pkg.get("max_bookings_per_month"),
    }


# ---------------------------------------------------------------------------
# MARKETPLACE (PUBLIC)
# ---------------------------------------------------------------------------
@api.get("/marketplace/categories")
async def list_categories():
    return CATEGORIES


async def _ratings_map(business_ids: List[str]) -> dict:
    pipe = [
        {"$match": {"business_id": {"$in": business_ids}}},
        {"$group": {"_id": "$business_id", "avg": {"$avg": "$rating"}, "count": {"$sum": 1}}},
    ]
    rows = await db.reviews.aggregate(pipe).to_list(len(business_ids) or 1)
    return {r["_id"]: {"avg_rating": round(r["avg"], 1), "review_count": r["count"]} for r in rows}


@api.get("/marketplace/businesses")
async def list_marketplace(
    category: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 50,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
):
    q: dict = {}
    if category and category != "All":
        q["category"] = category
    if search:
        q["$or"] = [
            {"name": {"$regex": re.escape(search), "$options": "i"}},
            {"description": {"$regex": re.escape(search), "$options": "i"}},
            {"location": {"$regex": re.escape(search), "$options": "i"}},
        ]
    items = await db.businesses.find(q, {"_id": 0}).limit(limit).to_list(limit)
    ratings = await _ratings_map([b["id"] for b in items])
    out = []
    for b in items:
        svc_count = await db.services.count_documents({"business_id": b["id"], "is_active": True})
        item = {**_business_to_out(b), "services_count": svc_count, "distance_km": None,
                **ratings.get(b["id"], {"avg_rating": None, "review_count": 0})}
        if lat is not None and lng is not None and item.get("lat") is not None and item.get("lng") is not None:
            item["distance_km"] = round(_haversine_km(lat, lng, item["lat"], item["lng"]), 1)
        out.append(item)
    if lat is not None and lng is not None:
        out.sort(key=lambda x: (not x["is_featured"], x["distance_km"] is None, x["distance_km"] or 0))
    else:
        out.sort(key=lambda x: (not x["is_featured"], x.get("created_at", "")))
    return out


@api.get("/marketplace/recommendations")
async def marketplace_recommendations(lat: float, lng: float, limit: int = 6, max_km: float = 150):
    items = await db.businesses.find(
        {"lat": {"$type": "number"}, "lng": {"$type": "number"}}, {"_id": 0}
    ).to_list(500)
    scored = []
    for b in items:
        dist = _haversine_km(lat, lng, b["lat"], b["lng"])
        if dist <= max_km:
            scored.append((dist, b))
    scored.sort(key=lambda x: x[0])
    ratings = await _ratings_map([b["id"] for _, b in scored[:limit]])
    out = []
    for dist, b in scored[:limit]:
        svc_count = await db.services.count_documents({"business_id": b["id"], "is_active": True})
        out.append({**_business_to_out(b), "services_count": svc_count, "distance_km": round(dist, 1),
                    **ratings.get(b["id"], {"avg_rating": None, "review_count": 0})})
    return out


@api.get("/marketplace/businesses/{slug}")
async def get_marketplace_business(slug: str):
    biz = await db.businesses.find_one({"slug": slug}, {"_id": 0})
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found")
    svcs = await db.services.find({"business_id": biz["id"], "is_active": True}, {"_id": 0}).sort("created_at", 1).to_list(100)
    staff = await db.staff.find(
        {"business_id": biz["id"], "is_active": True},
        {"_id": 0, "id": 1, "name": 1, "position": 1, "role": 1},
    ).to_list(50)
    reviews = await db.reviews.find({"business_id": biz["id"]}, {"_id": 0}).sort("created_at", -1).to_list(20)
    ratings = await _ratings_map([biz["id"]])
    return {**_business_to_out(biz), "services": [_service_to_out_fill(s) for s in svcs], "staff": staff,
            "reviews": reviews, **ratings.get(biz["id"], {"avg_rating": None, "review_count": 0})}


@api.get("/marketplace/businesses/{slug}/available-slots")
async def get_marketplace_slots(slug: str, date: str, service_id: str, staff_id: Optional[str] = None):
    biz = await db.businesses.find_one({"slug": slug}, {"_id": 0})
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found")
    svc = await db.services.find_one({"id": service_id, "business_id": biz["id"]}, {"_id": 0})
    if not svc:
        raise HTTPException(status_code=404, detail="Service not found")
    try:
        target = datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    dow = target.weekday()
    windows = [s for s in biz.get("availability", []) if s["day_of_week"] == dow]

    duration = int(svc["duration_minutes"])
    buffer = int(svc.get("buffer_minutes", 0))

    # If a specific staff is chosen, only consider their bookings as blocking.
    # Else, consider all bookings on the business (any staff) for global view.
    booking_q = {"business_id": biz["id"], "date": date, "status": "confirmed"}
    if staff_id:
        booking_q["staff_id"] = staff_id
    existing = await db.bookings.find(booking_q, {"_id": 0}).to_list(500)
    booked_intervals = []
    for b in existing:
        b_start = to_min(b["start_time"])
        b_end = b_start + int(b["duration_minutes"])
        b_buf = int(b.get("buffer_minutes", 0))
        booked_intervals.append((b_start, b_end + b_buf))

    slots = []
    step = 15
    for w in windows:
        cur = to_min(w["start_time"])
        end = to_min(w["end_time"])
        while cur + duration <= end:
            new_end = cur + duration + buffer
            overlap = False
            for bs, be in booked_intervals:
                if not (new_end <= bs or cur >= be):
                    overlap = True
                    break
            if not overlap:
                slots.append(from_min(cur))
            cur += step
    return {"date": date, "service_id": service_id, "duration_minutes": duration, "buffer_minutes": buffer, "slots": slots}


# ---------------------------------------------------------------------------
# BOOKINGS (PUBLIC + MANAGE)
# ---------------------------------------------------------------------------
@api.post("/bookings")
async def create_booking(input: BookingIn, request: Request):
    biz = await db.businesses.find_one({"slug": input.business_slug}, {"_id": 0})
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found")
    svc = await db.services.find_one({"id": input.service_id, "business_id": biz["id"], "is_active": True}, {"_id": 0})
    if not svc:
        raise HTTPException(status_code=404, detail="Service not found")
    # Package-based booking limit for owner
    owner = await db.users.find_one({"user_id": biz["owner_id"]}, {"_id": 0})
    if owner:
        owner_pkg = await get_package_for_user(owner)
        max_bookings = owner_pkg.get("max_bookings_per_month")
        if max_bookings is not None:
            mk = month_key(now_utc())
            count = await db.bookings.count_documents(
                {"business_id": biz["id"], "date": {"$regex": f"^{mk}"}, "status": {"$in": ["confirmed", "rescheduled"]}}
            )
            if count >= int(max_bookings):
                raise HTTPException(
                    status_code=402,
                    detail=f"This business has reached its monthly booking limit ({max_bookings}). Please try again next month.",
                )

    # Validate slot
    try:
        target = datetime.strptime(input.date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date")
    dow = target.weekday()
    windows = [s for s in biz.get("availability", []) if s["day_of_week"] == dow]
    if not windows:
        raise HTTPException(status_code=400, detail="No availability on this day")
    start = to_min(input.start_time)
    end = start + int(svc["duration_minutes"])
    inside = any(to_min(w["start_time"]) <= start and end <= to_min(w["end_time"]) for w in windows)
    if not inside:
        raise HTTPException(status_code=400, detail="Time slot outside availability")

    existing = await db.bookings.find(
        {"business_id": biz["id"], "date": input.date, "status": "confirmed"}, {"_id": 0}
    ).to_list(500)
    chosen_staff_name = ""
    if input.staff_id:
        chosen_staff = await db.staff.find_one(
            {"id": input.staff_id, "business_id": biz["id"], "is_active": True}, {"_id": 0}
        )
        if not chosen_staff:
            raise HTTPException(status_code=400, detail="Selected staff is not available")
        if svc.get("staff_ids") and input.staff_id not in svc["staff_ids"]:
            raise HTTPException(status_code=400, detail="Selected staff does not offer this service")
        chosen_staff_name = chosen_staff.get("name", "")
    for b in existing:
        # When staff is selected, only that staff's bookings count as conflicts.
        if input.staff_id and b.get("staff_id") and b["staff_id"] != input.staff_id:
            continue
        b_start = to_min(b["start_time"])
        b_end = b_start + int(b["duration_minutes"]) + int(b.get("buffer_minutes", 0))
        new_end = end + int(svc.get("buffer_minutes", 0))
        if not (new_end <= b_start or start >= b_end):
            raise HTTPException(status_code=400, detail="Time slot is no longer available")

    user = await get_optional_user(request)
    booking_id = f"bk_{uuid.uuid4().hex[:12]}"
    manage_token = secrets.token_urlsafe(24)
    doc = {
        "id": booking_id,
        "business_id": biz["id"],
        "business_name": biz["name"],
        "business_slug": biz["slug"],
        "service_id": svc["id"],
        "service_name": svc["name"],
        "duration_minutes": int(svc["duration_minutes"]),
        "buffer_minutes": int(svc.get("buffer_minutes", 0)),
        "price_cents": int(svc.get("price_cents", 0)),
        "currency": svc.get("currency", "USD"),
        "date": input.date,
        "start_time": input.start_time,
        "end_time": from_min(end),
        "guest_name": input.guest_name.strip(),
        "guest_email": input.guest_email.lower().strip(),
        "guest_phone": input.guest_phone or "",
        "notes": input.notes or "",
        "customer_user_id": user["user_id"] if user else None,
        "status": "confirmed",
        "manage_token": manage_token,
        "staff_id": input.staff_id,
        "staff_name": chosen_staff_name,
        "viewer_timezone": input.viewer_timezone or biz.get("timezone", "UTC"),
        "created_at": now_utc().isoformat(),
    }
    await db.bookings.insert_one(doc)
    doc.pop("_id", None)

    await mock_email(
        to=input.guest_email,
        subject=f"Your booking at {biz['name']} is confirmed",
        body=(
            f"Hi {input.guest_name},\n\n"
            f"Your booking is confirmed!\n\n"
            f"Service: {svc['name']}\n"
            f"Date: {input.date}\n"
            f"Time: {input.start_time} – {doc['end_time']} ({biz.get('timezone','UTC')})\n\n"
            f"A calendar invite is attached — add it to Google or Outlook.\n\n"
            f"Manage your booking: {FRONTEND_URL}/booking/{manage_token}"
        ),
        attachments=ics_attachment(doc),
    )
    owner_email = (owner or {}).get("email")
    if owner_email:
        await mock_email(
            to=owner_email,
            subject=f"New booking from {input.guest_name}",
            body=f"{input.guest_name} booked {svc['name']} on {input.date} at {input.start_time}.",
        )

    return doc


@api.get("/bookings/manage/{manage_token}")
async def get_booking_by_token(manage_token: str):
    b = await db.bookings.find_one({"manage_token": manage_token}, {"_id": 0})
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    b["review"] = await db.reviews.find_one({"booking_id": b["id"]}, {"_id": 0})
    return b


@api.get("/bookings/manage/{manage_token}/calendar.ics")
async def booking_calendar_ics(manage_token: str):
    b = await db.bookings.find_one({"manage_token": manage_token}, {"_id": 0})
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    return Response(
        content=build_booking_ics(b),
        media_type="text/calendar",
        headers={"Content-Disposition": 'attachment; filename="booking.ics"'},
    )


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: Optional[str] = ""


@api.post("/bookings/manage/{manage_token}/review")
async def review_booking_by_token(manage_token: str, input: ReviewIn):
    b = await db.bookings.find_one({"manage_token": manage_token}, {"_id": 0})
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    if b.get("status") == "cancelled":
        raise HTTPException(status_code=400, detail="Cannot review a cancelled booking")
    existing = await db.reviews.find_one({"booking_id": b["id"]}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="You already reviewed this booking")
    doc = {
        "id": f"rev_{uuid.uuid4().hex[:12]}",
        "business_id": b["business_id"],
        "booking_id": b["id"],
        "service_name": b.get("service_name", ""),
        "rating": int(input.rating),
        "comment": (input.comment or "").strip(),
        "author_name": b.get("guest_name", "Guest"),
        "created_at": now_utc().isoformat(),
    }
    await db.reviews.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.post("/bookings/manage/{manage_token}/cancel")
async def cancel_booking_by_token(manage_token: str):
    b = await db.bookings.find_one({"manage_token": manage_token}, {"_id": 0})
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    if b["status"] == "cancelled":
        return b
    await db.bookings.update_one(
        {"manage_token": manage_token},
        {"$set": {"status": "cancelled", "cancelled_at": now_utc().isoformat()}},
    )
    await mock_email(
        to=b["guest_email"],
        subject=f"Your booking at {b['business_name']} is cancelled",
        body=f"Your booking on {b['date']} at {b['start_time']} has been cancelled.",
    )
    owner = await db.businesses.find_one({"id": b["business_id"]}, {"_id": 0})
    if owner:
        owner_user = await db.users.find_one({"user_id": owner["owner_id"]}, {"_id": 0})
        if owner_user:
            await mock_email(
                to=owner_user["email"],
                subject=f"Booking cancelled: {b['guest_name']}",
                body=f"{b['guest_name']} cancelled their {b['service_name']} on {b['date']} {b['start_time']}.",
            )
    b = await db.bookings.find_one({"manage_token": manage_token}, {"_id": 0})
    return b


@api.post("/bookings/manage/{manage_token}/reschedule")
async def reschedule_booking_by_token(manage_token: str, input: RescheduleIn):
    b = await db.bookings.find_one({"manage_token": manage_token}, {"_id": 0})
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    if b["status"] == "cancelled":
        raise HTTPException(status_code=400, detail="Cannot reschedule a cancelled booking")
    biz = await db.businesses.find_one({"id": b["business_id"]}, {"_id": 0})
    # validate
    try:
        target = datetime.strptime(input.date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date")
    dow = target.weekday()
    windows = [s for s in biz.get("availability", []) if s["day_of_week"] == dow]
    if not windows:
        raise HTTPException(status_code=400, detail="No availability on this day")
    start = to_min(input.start_time)
    duration = int(b["duration_minutes"])
    end = start + duration
    inside = any(to_min(w["start_time"]) <= start and end <= to_min(w["end_time"]) for w in windows)
    if not inside:
        raise HTTPException(status_code=400, detail="Time slot outside availability")

    existing = await db.bookings.find(
        {"business_id": biz["id"], "date": input.date, "status": "confirmed", "id": {"$ne": b["id"]}}, {"_id": 0}
    ).to_list(500)
    for ob in existing:
        b_start = to_min(ob["start_time"])
        b_end = b_start + int(ob["duration_minutes"]) + int(ob.get("buffer_minutes", 0))
        new_end = end + int(b.get("buffer_minutes", 0))
        if not (new_end <= b_start or start >= b_end):
            raise HTTPException(status_code=400, detail="Time slot is no longer available")

    await db.bookings.update_one(
        {"manage_token": manage_token},
        {
            "$set": {
                "date": input.date,
                "start_time": input.start_time,
                "end_time": from_min(end),
                "status": "confirmed",
                "rescheduled_at": now_utc().isoformat(),
            }
        },
    )
    await mock_email(
        to=b["guest_email"],
        subject=f"Booking rescheduled at {b['business_name']}",
        body=f"Hi {b.get('guest_name','')},\n\nYour booking is moved to {input.date} at {input.start_time}.\n\nAn updated calendar invite is attached.\n\nManage your booking: {FRONTEND_URL}/booking/{manage_token}",
        attachments=ics_attachment({**b, "date": input.date, "start_time": input.start_time, "end_time": from_min(end)}),
    )
    b = await db.bookings.find_one({"manage_token": manage_token}, {"_id": 0})
    return b


@api.get("/me/customer-bookings")
async def my_customer_bookings(user: dict = Depends(get_current_user)):
    bookings = await db.bookings.find({"customer_user_id": user["user_id"]}, {"_id": 0}).sort([("date", -1), ("start_time", -1)]).to_list(500)
    return bookings


# ---------------------------------------------------------------------------
# STRIPE PAYMENTS (plan upgrade + featured promotion)
# ---------------------------------------------------------------------------
stripe.api_key = os.environ.get("STRIPE_SECRET_KEY")
STRIPE_WEBHOOK_SECRET = os.environ.get("STRIPE_WEBHOOK_SECRET", "")


def _stripe_get_or_create_price(lookup_key: str, product_name: str, amount_cents: int, interval: Optional[str] = None):
    existing = stripe.Price.list(lookup_keys=[lookup_key], active=True, limit=1).data
    if existing and existing[0].unit_amount == amount_cents:
        return existing[0]
    if existing:
        stripe.Price.modify(existing[0].id, active=False)
    product = None
    for p in stripe.Product.list(active=True, limit=100).data:
        md = p.metadata.to_dict() if hasattr(p.metadata, "to_dict") else dict(p.metadata or {})
        if md.get("emergent_product_id") == lookup_key:
            product = p
            break
    if not product:
        product = stripe.Product.create(
            name=product_name,
            tax_code="txcd_10103001",
            metadata={"managed_by": "emergent", "emergent_product_id": lookup_key},
        )
    kwargs = dict(product=product.id, unit_amount=amount_cents, currency="usd",
                  lookup_key=lookup_key, transfer_lookup_key=True)
    if interval:
        kwargs["recurring"] = {"interval": interval}
    return stripe.Price.create(**kwargs)


def _stripe_create_session(price_id: str, mode: str, success_url: str, cancel_url: str, metadata: dict):
    kwargs = dict(
        line_items=[{"price": price_id, "quantity": 1}],
        mode=mode,
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata,
    )
    try:
        return stripe.checkout.Session.create(**kwargs, managed_payments={"enabled": True})
    except stripe.error.InvalidRequestError as e:
        msg = (e.user_message or "").lower()
        if "managed payments" in msg or "ineligible" in msg:
            return stripe.checkout.Session.create(
                **kwargs, automatic_tax={"enabled": True}, billing_address_collection="required"
            )
        raise


class CheckoutIn(BaseModel):
    item_type: Literal["plan", "featured"]
    package_slug: Optional[str] = None
    origin_url: str


@api.post("/payments/checkout")
async def create_payment_checkout(input: CheckoutIn, user: dict = Depends(get_current_user)):
    require_owner(user)
    biz = await get_owner_business(user["user_id"])
    if input.item_type == "plan":
        slug = input.package_slug or "paid"
        pkg = await db.packages.find_one({"slug": slug, "is_active": True}, {"_id": 0})
        if not pkg or not pkg.get("monthly_price_cents"):
            raise HTTPException(status_code=400, detail="Package not available for purchase")
        amount = int(pkg["monthly_price_cents"])
        lookup_key = f"pkg_{slug}"
        product_name = f"{pkg['name']} Plan (monthly)"
        mode = "subscription"
        interval = "month"
    else:
        settings = await db.site_settings.find_one({"id": "site_settings"}, {"_id": 0}) or {}
        amount = int(settings.get("featured_price_cents", 4900))
        lookup_key = "featured_spotlight"
        product_name = "Featured Spotlight (30 days)"
        mode = "payment"
        interval = None
        if not biz:
            raise HTTPException(status_code=400, detail="Create a business first")
    price = await asyncio.to_thread(_stripe_get_or_create_price, lookup_key, product_name, amount, interval)
    metadata = {
        "user_id": user["user_id"],
        "business_id": (biz or {}).get("id", ""),
        "item_type": input.item_type,
        "package_slug": input.package_slug or "",
    }
    session = await asyncio.to_thread(
        _stripe_create_session,
        price.id,
        mode,
        f"{input.origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}",
        f"{input.origin_url}/payment/cancel",
        metadata,
    )
    await db.payment_transactions.insert_one({
        "session_id": session.id,
        "user_id": user["user_id"],
        "business_id": (biz or {}).get("id"),
        "item_type": input.item_type,
        "package_slug": input.package_slug or ("paid" if input.item_type == "plan" else None),
        "amount": amount,
        "currency": "usd",
        "status": "initiated",
        "payment_status": "pending",
        "fulfilled": False,
        "created_at": now_utc().isoformat(),
        "updated_at": now_utc().isoformat(),
    })
    return {"checkout_url": session.url, "session_id": session.id}


async def _fulfill_payment(session_id: str):
    txn = await db.payment_transactions.find_one_and_update(
        {"session_id": session_id, "payment_status": "paid", "fulfilled": {"$ne": True}},
        {"$set": {"fulfilled": True, "updated_at": now_utc().isoformat()}},
    )
    if not txn:
        return
    if txn["item_type"] == "plan":
        slug = txn.get("package_slug") or "paid"
        await db.users.update_one(
            {"user_id": txn["user_id"]},
            {"$set": {"plan": "paid", "package_slug": slug, "plan_started_at": now_utc().isoformat()}},
        )
        await db.businesses.update_one(
            {"owner_id": txn["user_id"]}, {"$set": {"plan": "paid", "package_slug": slug}}
        )
    elif txn["item_type"] == "featured" and txn.get("business_id"):
        settings = await db.site_settings.find_one({"id": "site_settings"}, {"_id": 0}) or {}
        days = int(settings.get("featured_days", 30))
        biz = await db.businesses.find_one({"id": txn["business_id"]}, {"_id": 0, "featured_until": 1})
        base = now_utc()
        existing = (biz or {}).get("featured_until")
        if existing:
            try:
                cur = datetime.fromisoformat(existing)
                if cur > base:
                    base = cur
            except ValueError:
                pass
        await db.businesses.update_one(
            {"id": txn["business_id"]},
            {"$set": {"is_featured": True, "featured_until": (base + timedelta(days=days)).isoformat()}},
        )


@api.get("/payments/status/{session_id}")
async def payment_status(session_id: str):
    record = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
    if not record:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if record.get("payment_status") != "paid":
        try:
            s = await asyncio.to_thread(stripe.checkout.Session.retrieve, session_id)
            if s.payment_status == "paid" or s.status == "complete":
                await db.payment_transactions.update_one(
                    {"session_id": session_id, "payment_status": {"$ne": "paid"}},
                    {"$set": {"status": "completed", "payment_status": "paid",
                              "updated_at": now_utc().isoformat()}},
                )
                await _fulfill_payment(session_id)
                record = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
        except stripe.error.StripeError:
            pass
    return {"session_id": record["session_id"], "status": record["status"],
            "payment_status": record["payment_status"], "item_type": record.get("item_type")}


@app.post("/api/stripe/webhook")
async def stripe_webhook(request: Request):
    payload = await request.body()
    sig = request.headers.get("stripe-signature", "")
    try:
        event = stripe.Webhook.construct_event(payload, sig, STRIPE_WEBHOOK_SECRET)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid signature")
    obj, t = event["data"]["object"], event["type"]
    if t == "checkout.session.completed":
        await db.payment_transactions.update_one(
            {"session_id": obj["id"], "payment_status": {"$ne": "paid"}},
            {"$set": {"status": "completed", "payment_status": obj.get("payment_status", "paid"),
                      "updated_at": now_utc().isoformat()}},
        )
        await _fulfill_payment(obj["id"])
    elif t == "checkout.session.expired":
        await db.payment_transactions.update_one(
            {"session_id": obj["id"]},
            {"$set": {"status": "expired", "payment_status": "expired", "updated_at": now_utc().isoformat()}},
        )
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# OWNER: REVIEWS (with replies) + PAYMENT HISTORY
# ---------------------------------------------------------------------------
@api.get("/me/reviews")
async def my_business_reviews(user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found")
    return await db.reviews.find({"business_id": biz["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)


class ReviewReplyIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


@api.post("/me/reviews/{review_id}/reply")
async def reply_to_review(review_id: str, input: ReviewReplyIn, user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found")
    require_write_role(role)
    review = await db.reviews.find_one({"id": review_id}, {"_id": 0})
    if not review or review["business_id"] != biz["id"]:
        raise HTTPException(status_code=404, detail="Review not found")
    reply = {"text": input.text.strip(), "author_name": biz["name"], "replied_at": now_utc().isoformat()}
    await db.reviews.update_one({"id": review_id}, {"$set": {"reply": reply}})
    return {**review, "reply": reply}


@api.get("/me/payments")
async def my_payments(user: dict = Depends(get_current_user)):
    require_owner(user)
    txns = await db.payment_transactions.find(
        {"user_id": user["user_id"]}, {"_id": 0}
    ).sort("created_at", -1).to_list(200)
    return txns


# ---------------------------------------------------------------------------
# PLAN
# ---------------------------------------------------------------------------
@api.post("/me/plan/cancel")
async def cancel_plan(user: dict = Depends(get_current_user)):
    require_owner(user)
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"plan": "free", "package_slug": "free"}})
    await db.businesses.update_one({"owner_id": user["user_id"]}, {"$set": {"plan": "free", "package_slug": "free"}})
    return {"plan": "free", "package_slug": "free"}


# ---------------------------------------------------------------------------
# DEBUG / Mock email viewer
# ---------------------------------------------------------------------------
@api.get("/mock-emails")
async def list_mock_emails():
    emails = await db.mock_emails.find({}, {"_id": 0}).sort("sent_at", -1).limit(50).to_list(50)
    return emails


@api.get("/")
async def root():
    return {"app": "ReservePro", "version": "2.0.0"}


# ---------------------------------------------------------------------------
# PACKAGES, BANNERS, SITE SETTINGS, ADMIN
# ---------------------------------------------------------------------------

DEFAULT_PACKAGES = [
    {
        "id": "pkg_free",
        "slug": "free",
        "name": "Free",
        "monthly_price_cents": 0,
        "max_services": 10,
        "max_bookings_per_month": 10,
        "features": {
            "buffer_time": False,
            "multi_staff": False,
            "custom_branding": False,
            "analytics": False,
            "integrations": False,
        },
        "hide_powered_by": False,
        "show_ads_on_business_page": True,
        "is_system": True,
        "is_active": True,
        "sort_order": 1,
    },
    {
        "id": "pkg_paid",
        "slug": "paid",
        "name": "Paid",
        "monthly_price_cents": 2900,
        "max_services": None,  # null = unlimited
        "max_bookings_per_month": None,
        "features": {
            "buffer_time": True,
            "multi_staff": True,
            "custom_branding": True,
            "analytics": True,
            "integrations": True,
        },
        "hide_powered_by": True,
        "show_ads_on_business_page": False,
        "is_system": True,
        "is_active": True,
        "sort_order": 2,
    },
]

DEFAULT_SITE_SETTINGS = {
    "id": "site_settings",
    "brand_name": "ReservePro",
    "hero_title": "Find local pros. Book in seconds.",
    "hero_subtitle": "Discover trusted businesses in your city — barbers, coaches, tutors, dentists, consultants. Pick a time, pay later, and you're set.",
    "tagline": "A booking marketplace, reimagined",
    "primary_color": "#059669",
    "featured_categories": CATEGORIES[:4],
    "footer_text": "© ReservePro. All rights reserved.",
    "featured_price_cents": 4900,
    "featured_days": 30,
}

ADMIN_PERMISSIONS = [
    "manage_users",
    "manage_packages",
    "manage_banners",
    "manage_settings",
    "manage_businesses",
]


async def get_package_for_user(user: dict) -> dict:
    """Resolve the package document the owner is currently on."""
    slug = user.get("package_slug") or user.get("plan") or "free"
    pkg = await db.packages.find_one({"slug": slug}, {"_id": 0})
    if not pkg:
        pkg = await db.packages.find_one({"slug": "free"}, {"_id": 0})
    return pkg or DEFAULT_PACKAGES[0]


async def get_package_by_slug(slug: str) -> Optional[dict]:
    return await db.packages.find_one({"slug": slug}, {"_id": 0})


def has_permission(user: dict, perm: str) -> bool:
    if user.get("role") == "super_admin":
        return True
    if user.get("role") == "admin":
        return perm in (user.get("permissions") or [])
    return False


def require_admin(user: dict, perm: Optional[str] = None):
    if user.get("role") not in ("admin", "super_admin"):
        raise HTTPException(status_code=403, detail="Admin role required")
    if perm and not has_permission(user, perm):
        raise HTTPException(status_code=403, detail=f"Missing permission: {perm}")


def require_super_admin(user: dict):
    if user.get("role") != "super_admin":
        raise HTTPException(status_code=403, detail="Super admin only")


# ---- Pydantic models ----

class PackageIn(BaseModel):
    name: str
    slug: Optional[str] = None
    monthly_price_cents: int = 0
    max_services: Optional[int] = None
    max_bookings_per_month: Optional[int] = None
    features: dict = Field(default_factory=dict)
    hide_powered_by: bool = False
    show_ads_on_business_page: bool = True
    is_active: bool = True
    sort_order: int = 99


class PackageUpdate(BaseModel):
    name: Optional[str] = None
    monthly_price_cents: Optional[int] = None
    max_services: Optional[int] = None
    max_bookings_per_month: Optional[int] = None
    features: Optional[dict] = None
    hide_powered_by: Optional[bool] = None
    show_ads_on_business_page: Optional[bool] = None
    is_active: Optional[bool] = None
    sort_order: Optional[int] = None


class BannerIn(BaseModel):
    title: str
    link_url: Optional[str] = ""
    placement: Literal["homepage_top", "homepage_sidebar", "between_cards", "business_page"]
    target_audience: Literal["all", "free_users"] = "all"
    is_active: bool = True
    sort_order: int = 0


class BannerUpdate(BaseModel):
    title: Optional[str] = None
    link_url: Optional[str] = None
    placement: Optional[Literal["homepage_top", "homepage_sidebar", "between_cards", "business_page"]] = None
    target_audience: Optional[Literal["all", "free_users"]] = None
    is_active: Optional[bool] = None
    sort_order: Optional[int] = None


class SiteSettingsUpdate(BaseModel):
    brand_name: Optional[str] = None
    hero_title: Optional[str] = None
    hero_subtitle: Optional[str] = None
    tagline: Optional[str] = None
    primary_color: Optional[str] = None
    featured_categories: Optional[List[str]] = None
    footer_text: Optional[str] = None
    featured_price_cents: Optional[int] = None
    featured_days: Optional[int] = None


class AdminCreateIn(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=6)
    permissions: List[str] = Field(default_factory=list)


class AdminPermsIn(BaseModel):
    permissions: List[str]


class BusinessPackageOverrideIn(BaseModel):
    package_slug: str


# ---- Seeding ----

async def seed_packages():
    for pkg in DEFAULT_PACKAGES:
        existing = await db.packages.find_one({"slug": pkg["slug"]}, {"_id": 0})
        if not existing:
            doc = {**pkg, "created_at": now_utc().isoformat()}
            await db.packages.insert_one(doc)


async def seed_site_settings():
    existing = await db.site_settings.find_one({"id": "site_settings"}, {"_id": 0})
    if not existing:
        await db.site_settings.insert_one({**DEFAULT_SITE_SETTINGS, "updated_at": now_utc().isoformat()})


async def seed_super_admin():
    email = "superadmin@reservepro.com"
    password = "superadmin123456"
    existing = await db.users.find_one({"email": email})
    if not existing:
        await db.users.insert_one(
            {
                "user_id": f"user_{uuid.uuid4().hex[:12]}",
                "email": email,
                "password_hash": hash_password(password),
                "name": "Super Admin",
                "role": "super_admin",
                "auth_provider": "local",
                "plan": "paid",
                "package_slug": "paid",
                "permissions": ADMIN_PERMISSIONS,
                "created_at": now_utc().isoformat(),
            }
        )
    else:
        # Ensure role is super_admin
        if existing.get("role") != "super_admin":
            await db.users.update_one(
                {"email": email}, {"$set": {"role": "super_admin", "permissions": ADMIN_PERMISSIONS}}
            )
        if not verify_password(password, existing.get("password_hash", "")):
            await db.users.update_one({"email": email}, {"$set": {"password_hash": hash_password(password)}})


# ---- Public site routes ----

@api.get("/site/settings")
async def public_site_settings():
    s = await db.site_settings.find_one({"id": "site_settings"}, {"_id": 0})
    return {**DEFAULT_SITE_SETTINGS, **(s or {})}


@api.get("/site/banners")
async def public_site_banners(
    placement: Optional[str] = None,
    for_business_slug: Optional[str] = None,
):
    """Return active banners. If for_business_slug is given (public business page),
    only include banners whose target_audience matches (free businesses see free_users + all)."""
    q = {"is_active": True}
    if placement:
        q["placement"] = placement
    items = await db.banners.find(q, {"_id": 0}).sort("sort_order", 1).to_list(50)

    # Audience filter for business pages
    if placement == "business_page" and for_business_slug:
        biz = await db.businesses.find_one({"slug": for_business_slug}, {"_id": 0, "owner_id": 1})
        if not biz:
            return []
        owner = await db.users.find_one({"user_id": biz["owner_id"]}, {"_id": 0, "package_slug": 1, "plan": 1})
        pkg = await get_package_for_user(owner or {})
        if not pkg.get("show_ads_on_business_page", True):
            return []
        # Now allow both "all" and "free_users" banners since this business is on a free-like package
        return items

    # On the marketplace, "free_users" means promote upgrades to free businesses — still show to public, but
    # downstream UI can treat them as upgrade-CTA banners. We simply return all matching here.
    return items


@api.get("/site/packages")
async def public_packages():
    pkgs = await db.packages.find({"is_active": True}, {"_id": 0}).sort("sort_order", 1).to_list(20)
    return pkgs


# ---- Banner photo upload (admin) ----

@api.post("/admin/banners/{banner_id}/photo")
async def upload_banner_photo(
    banner_id: str, file: UploadFile = File(...), user: dict = Depends(get_current_user)
):
    require_admin(user, "manage_banners")
    banner = await db.banners.find_one({"id": banner_id}, {"_id": 0})
    if not banner:
        raise HTTPException(status_code=404, detail="Banner not found")
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Image required")
    data = await file.read()
    if len(data) > 6 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image too large (max 6MB)")
    ext = (file.filename.rsplit(".", 1)[-1] if "." in (file.filename or "") else "jpg").lower()
    if ext not in {"jpg", "jpeg", "png", "webp", "gif"}:
        ext = "jpg"
    path = f"{APP_NAME}/banners/{banner_id}/{uuid.uuid4().hex}.{ext}"
    result = put_object(path, data, file.content_type)
    await db.banners.update_one({"id": banner_id}, {"$set": {"image_path": result["path"]}})
    return {"image_url": f"/api/files/{result['path']}", "path": result["path"]}


# ---- Admin routes ----

@api.get("/admin/me")
async def admin_me(user: dict = Depends(get_current_user)):
    require_admin(user)
    return {
        "user_id": user["user_id"],
        "email": user["email"],
        "name": user.get("name", ""),
        "role": user["role"],
        "permissions": user.get("permissions", []),
        "all_permissions": ADMIN_PERMISSIONS,
    }


@api.get("/admin/users")
async def admin_list_users(user: dict = Depends(get_current_user)):
    require_admin(user, "manage_users")
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", -1).to_list(500)
    return users


@api.post("/admin/admins")
async def admin_create_admin(input: AdminCreateIn, user: dict = Depends(get_current_user)):
    require_super_admin(user)
    email = input.email.lower().strip()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    bad = [p for p in input.permissions if p not in ADMIN_PERMISSIONS]
    if bad:
        raise HTTPException(status_code=400, detail=f"Invalid permissions: {bad}")
    doc = {
        "user_id": f"user_{uuid.uuid4().hex[:12]}",
        "email": email,
        "name": input.name,
        "password_hash": hash_password(input.password),
        "role": "admin",
        "auth_provider": "local",
        "plan": "paid",
        "package_slug": "paid",
        "permissions": input.permissions,
        "created_at": now_utc().isoformat(),
    }
    await db.users.insert_one(doc)
    doc.pop("_id", None)
    doc.pop("password_hash", None)
    return doc


@api.put("/admin/admins/{user_id}/permissions")
async def admin_update_perms(user_id: str, input: AdminPermsIn, user: dict = Depends(get_current_user)):
    require_super_admin(user)
    target = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not target or target.get("role") not in ("admin", "super_admin"):
        raise HTTPException(status_code=404, detail="Admin not found")
    if target.get("role") == "super_admin":
        raise HTTPException(status_code=400, detail="Cannot edit super admin permissions")
    bad = [p for p in input.permissions if p not in ADMIN_PERMISSIONS]
    if bad:
        raise HTTPException(status_code=400, detail=f"Invalid permissions: {bad}")
    await db.users.update_one({"user_id": user_id}, {"$set": {"permissions": input.permissions}})
    return {"ok": True}


@api.delete("/admin/admins/{user_id}")
async def admin_delete_admin(user_id: str, user: dict = Depends(get_current_user)):
    require_super_admin(user)
    target = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not target or target.get("role") != "admin":
        raise HTTPException(status_code=404, detail="Admin not found")
    await db.users.delete_one({"user_id": user_id})
    return {"ok": True}


@api.get("/admin/packages")
async def admin_list_packages(user: dict = Depends(get_current_user)):
    require_admin(user, "manage_packages")
    pkgs = await db.packages.find({}, {"_id": 0}).sort("sort_order", 1).to_list(50)
    return pkgs


@api.post("/admin/packages")
async def admin_create_package(input: PackageIn, user: dict = Depends(get_current_user)):
    require_admin(user, "manage_packages")
    slug = (input.slug or slugify(input.name))
    if await db.packages.find_one({"slug": slug}, {"_id": 0}):
        raise HTTPException(status_code=400, detail="Slug already exists")
    doc = {
        "id": f"pkg_{uuid.uuid4().hex[:10]}",
        "slug": slug,
        "name": input.name,
        "monthly_price_cents": int(input.monthly_price_cents),
        "max_services": input.max_services,
        "max_bookings_per_month": input.max_bookings_per_month,
        "features": input.features,
        "hide_powered_by": input.hide_powered_by,
        "show_ads_on_business_page": input.show_ads_on_business_page,
        "is_active": input.is_active,
        "is_system": False,
        "sort_order": int(input.sort_order),
        "created_at": now_utc().isoformat(),
    }
    await db.packages.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/admin/packages/{slug}")
async def admin_update_package(slug: str, input: PackageUpdate, user: dict = Depends(get_current_user)):
    require_admin(user, "manage_packages")
    pkg = await db.packages.find_one({"slug": slug}, {"_id": 0})
    if not pkg:
        raise HTTPException(status_code=404, detail="Package not found")
    update = {k: v for k, v in input.model_dump().items() if v is not None}
    if update:
        await db.packages.update_one({"slug": slug}, {"$set": update})
    pkg = await db.packages.find_one({"slug": slug}, {"_id": 0})
    return pkg


@api.delete("/admin/packages/{slug}")
async def admin_delete_package(slug: str, user: dict = Depends(get_current_user)):
    require_admin(user, "manage_packages")
    pkg = await db.packages.find_one({"slug": slug}, {"_id": 0})
    if not pkg:
        raise HTTPException(status_code=404, detail="Package not found")
    if pkg.get("is_system"):
        raise HTTPException(status_code=400, detail="Cannot delete system package (Free/Paid)")
    # Move any users on this package back to free
    await db.users.update_many({"package_slug": slug}, {"$set": {"package_slug": "free", "plan": "free"}})
    await db.packages.delete_one({"slug": slug})
    return {"ok": True}


@api.get("/admin/businesses")
async def admin_list_businesses(user: dict = Depends(get_current_user)):
    require_admin(user, "manage_businesses")
    items = await db.businesses.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    out = []
    for b in items:
        owner = await db.users.find_one({"user_id": b["owner_id"]}, {"_id": 0, "email": 1, "name": 1, "package_slug": 1, "plan": 1})
        out.append({**_business_to_out(b), "owner_email": (owner or {}).get("email"), "owner_name": (owner or {}).get("name"), "owner_package": (owner or {}).get("package_slug") or (owner or {}).get("plan", "free")})
    return out


@api.put("/admin/businesses/{slug}/package")
async def admin_set_business_package(slug: str, input: BusinessPackageOverrideIn, user: dict = Depends(get_current_user)):
    require_admin(user, "manage_businesses")
    biz = await db.businesses.find_one({"slug": slug}, {"_id": 0})
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found")
    pkg = await db.packages.find_one({"slug": input.package_slug}, {"_id": 0})
    if not pkg:
        raise HTTPException(status_code=404, detail="Package not found")
    plan_value = "paid" if pkg["slug"] != "free" else "free"
    await db.users.update_one(
        {"user_id": biz["owner_id"]},
        {"$set": {"package_slug": pkg["slug"], "plan": plan_value}},
    )
    await db.businesses.update_one({"owner_id": biz["owner_id"]}, {"$set": {"plan": plan_value, "package_slug": pkg["slug"]}})
    return {"ok": True, "package": pkg["slug"]}


class FeaturedToggleIn(BaseModel):
    is_featured: bool
    days: int = 30


@api.put("/admin/businesses/{slug}/featured")
async def admin_set_business_featured(slug: str, input: FeaturedToggleIn, user: dict = Depends(get_current_user)):
    require_admin(user, "manage_businesses")
    biz = await db.businesses.find_one({"slug": slug}, {"_id": 0})
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found")
    if input.is_featured:
        update = {"is_featured": True, "featured_until": (now_utc() + timedelta(days=input.days)).isoformat()}
    else:
        update = {"is_featured": False, "featured_until": None}
    await db.businesses.update_one({"slug": slug}, {"$set": update})
    return {"ok": True, **update}


@api.get("/admin/banners")
async def admin_list_banners(user: dict = Depends(get_current_user)):
    require_admin(user, "manage_banners")
    items = await db.banners.find({}, {"_id": 0}).sort([("placement", 1), ("sort_order", 1)]).to_list(200)
    return items


@api.post("/admin/banners")
async def admin_create_banner(input: BannerIn, user: dict = Depends(get_current_user)):
    require_admin(user, "manage_banners")
    doc = {
        "id": f"bn_{uuid.uuid4().hex[:10]}",
        "title": input.title,
        "link_url": input.link_url or "",
        "placement": input.placement,
        "target_audience": input.target_audience,
        "is_active": input.is_active,
        "sort_order": int(input.sort_order),
        "image_path": None,
        "created_at": now_utc().isoformat(),
    }
    await db.banners.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/admin/banners/{banner_id}")
async def admin_update_banner(banner_id: str, input: BannerUpdate, user: dict = Depends(get_current_user)):
    require_admin(user, "manage_banners")
    update = {k: v for k, v in input.model_dump().items() if v is not None}
    res = await db.banners.update_one({"id": banner_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Banner not found")
    b = await db.banners.find_one({"id": banner_id}, {"_id": 0})
    return b


@api.delete("/admin/banners/{banner_id}")
async def admin_delete_banner(banner_id: str, user: dict = Depends(get_current_user)):
    require_admin(user, "manage_banners")
    res = await db.banners.delete_one({"id": banner_id})
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Banner not found")
    return {"ok": True}


@api.get("/admin/settings")
async def admin_get_settings(user: dict = Depends(get_current_user)):
    require_admin(user, "manage_settings")
    s = await db.site_settings.find_one({"id": "site_settings"}, {"_id": 0})
    return {**DEFAULT_SITE_SETTINGS, **(s or {})}


@api.put("/admin/settings")
async def admin_update_settings(input: SiteSettingsUpdate, user: dict = Depends(get_current_user)):
    require_admin(user, "manage_settings")
    update = {k: v for k, v in input.model_dump().items() if v is not None}
    update["updated_at"] = now_utc().isoformat()
    await db.site_settings.update_one(
        {"id": "site_settings"}, {"$set": update}, upsert=True
    )
    s = await db.site_settings.find_one({"id": "site_settings"}, {"_id": 0})
    return s


@api.get("/admin/stats")
async def admin_stats(user: dict = Depends(get_current_user)):
    require_admin(user)
    total_users = await db.users.count_documents({})
    owners = await db.users.count_documents({"role": "owner"})
    customers = await db.users.count_documents({"role": "customer"})
    admins = await db.users.count_documents({"role": {"$in": ["admin", "super_admin"]}})
    businesses = await db.businesses.count_documents({})
    bookings = await db.bookings.count_documents({})
    paid_owners = await db.users.count_documents({"role": "owner", "$or": [{"package_slug": {"$ne": "free"}}, {"plan": "paid"}]})
    return {
        "total_users": total_users,
        "owners": owners,
        "customers": customers,
        "admins": admins,
        "businesses": businesses,
        "bookings": bookings,
        "paid_owners": paid_owners,
    }


# ---------------------------------------------------------------------------
# STAFF (OWNER)
# ---------------------------------------------------------------------------

STAFF_ROLES = ["owner", "manager", "staff", "viewer"]


class StaffIn(BaseModel):
    name: str
    email: Optional[EmailStr] = None
    role: Literal["owner", "manager", "staff", "viewer"] = "staff"
    position: Optional[str] = ""
    is_active: bool = True


class StaffUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    role: Optional[Literal["owner", "manager", "staff", "viewer"]] = None
    position: Optional[str] = None
    is_active: Optional[bool] = None


@api.get("/me/staff")
async def list_staff(user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    if not biz:
        return []
    items = await db.staff.find({"business_id": biz["id"]}, {"_id": 0}).sort("created_at", 1).to_list(200)
    if not role_can_write(role):
        for it in items:
            it.pop("invite_token", None)
    return items


@api.post("/me/staff")
async def create_staff(input: StaffIn, user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    if not biz:
        if user.get("role") == "owner":
            raise HTTPException(status_code=400, detail="Create a business profile first")
        raise HTTPException(status_code=403, detail="Owner or business member only")
    require_write_role(role)
    owner = await db.users.find_one({"user_id": biz["owner_id"]}, {"_id": 0}) or user
    pkg = await get_package_for_user(owner)
    multi_staff = pkg.get("features", {}).get("multi_staff", False)
    if not multi_staff:
        existing = await db.staff.count_documents({"business_id": biz["id"], "is_active": True})
        if existing >= 1:
            raise HTTPException(
                status_code=402,
                detail="Multi-staff is a Paid plan feature. Upgrade to add more team members.",
            )
    doc = {
        "id": f"stf_{uuid.uuid4().hex[:10]}",
        "business_id": biz["id"],
        "name": input.name.strip(),
        "email": (input.email or "").lower().strip() if input.email else "",
        "role": input.role,
        "position": input.position or "",
        "is_active": input.is_active,
        "created_at": now_utc().isoformat(),
    }
    await db.staff.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/me/staff/{staff_id}")
async def update_staff(staff_id: str, input: StaffUpdate, user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    require_write_role(role)
    member = await db.staff.find_one({"id": staff_id, "business_id": biz["id"] if biz else ""}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=404, detail="Staff not found")
    update = {k: v for k, v in input.model_dump().items() if v is not None}
    if "email" in update and update["email"]:
        update["email"] = update["email"].lower().strip()
    if update:
        await db.staff.update_one({"id": staff_id}, {"$set": update})
    member = await db.staff.find_one({"id": staff_id}, {"_id": 0})
    return member


@api.delete("/me/staff/{staff_id}")
async def delete_staff(staff_id: str, user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    require_write_role(role)
    res = await db.staff.delete_one({"id": staff_id, "business_id": biz["id"] if biz else ""})
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Staff not found")
    return {"ok": True}


class StaffInviteAccept(BaseModel):
    pass  # Body intentionally empty — uses auth token


@api.post("/me/staff/{staff_id}/invite")
async def invite_staff(staff_id: str, user: dict = Depends(get_current_user)):
    biz, role = await resolve_business_for_user(user)
    require_write_role(role)
    member = await db.staff.find_one({"id": staff_id, "business_id": biz["id"] if biz else ""}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=404, detail="Staff not found")
    if not member.get("email"):
        raise HTTPException(status_code=400, detail="Add an email to this staff member before sending an invite.")
    if member.get("user_id"):
        raise HTTPException(status_code=400, detail="This staff member has already accepted an invite.")
    token = secrets.token_urlsafe(24)
    expires = (now_utc() + timedelta(days=7)).isoformat()
    await db.staff.update_one(
        {"id": staff_id},
        {"$set": {"invite_token": token, "invite_expires_at": expires, "invite_sent_at": now_utc().isoformat()}},
    )
    link = f"{FRONTEND_URL}/invite/{token}"
    await mock_email(
        to=member["email"],
        subject=f"You're invited to {biz['name']} on ReservePro",
        body=f"Hi {member.get('name','there')},\n\nYou've been invited to join {biz['name']} as {member['role']}.\n\nAccept your invite: {link}\n\nThis link expires in 7 days.",
    )
    return {"ok": True, "invite_link": f"/invite/{token}", "expires_at": expires}


@api.get("/staff/invite/{token}")
async def preview_invite(token: str):
    member = await db.staff.find_one({"invite_token": token}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=404, detail="Invalid or used invite")
    if member.get("user_id"):
        raise HTTPException(status_code=400, detail="Invite already accepted")
    expires = member.get("invite_expires_at")
    if expires:
        if isinstance(expires, str):
            try:
                exp_dt = datetime.fromisoformat(expires)
            except ValueError:
                exp_dt = None
        else:
            exp_dt = expires
        if exp_dt:
            if exp_dt.tzinfo is None:
                exp_dt = exp_dt.replace(tzinfo=timezone.utc)
            if exp_dt < now_utc():
                raise HTTPException(status_code=410, detail="Invite has expired")
    biz = await db.businesses.find_one({"id": member["business_id"]}, {"_id": 0, "name": 1, "slug": 1, "photo_path": 1})
    return {
        "business_name": biz.get("name") if biz else None,
        "business_slug": biz.get("slug") if biz else None,
        "photo_url": f"/api/files/{biz.get('photo_path')}" if biz and biz.get("photo_path") else None,
        "staff_name": member.get("name"),
        "staff_email": member.get("email"),
        "role": member.get("role"),
        "position": member.get("position", ""),
    }


@api.post("/staff/invite/{token}/accept")
async def accept_invite(token: str, user: dict = Depends(get_current_user)):
    member = await db.staff.find_one({"invite_token": token}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=404, detail="Invalid or used invite")
    if member.get("user_id"):
        raise HTTPException(status_code=400, detail="Invite already accepted")
    # Match email (case insensitive). Skip if user has no email match — still allow but warn.
    invited_email = (member.get("email") or "").lower().strip()
    user_email = (user.get("email") or "").lower().strip()
    if invited_email and invited_email != user_email:
        raise HTTPException(
            status_code=400,
            detail=f"This invite is for {invited_email}. Please log in with that account.",
        )
    await db.staff.update_one(
        {"id": member["id"]},
        {
            "$set": {
                "user_id": user["user_id"],
                "accepted_at": now_utc().isoformat(),
            }
        },
    )
    biz = await db.businesses.find_one({"id": member["business_id"]}, {"_id": 0, "name": 1, "slug": 1})
    return {
        "ok": True,
        "business_slug": biz.get("slug") if biz else None,
        "business_name": biz.get("name") if biz else None,
        "role": member["role"],
    }


# ---------------------------------------------------------------------------
# Wire up
# ---------------------------------------------------------------------------
app.include_router(api)

frontend_url = os.environ.get("FRONTEND_URL", "*")
allow_origins = [frontend_url] if frontend_url and frontend_url != "*" else ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
