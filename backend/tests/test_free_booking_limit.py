"""Extra test: free plan 10 bookings/month limit triggers 402 on 11th booking."""
import os
import uuid
import requests
from datetime import datetime, timedelta

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://reserve-pro-27.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


def auth(t):
    return {"Authorization": f"Bearer {t}", "Content-Type": "application/json"}


def next_weekday(weekday=0):
    today = datetime.utcnow().date()
    days_ahead = (weekday - today.weekday()) % 7
    if days_ahead == 0:
        days_ahead = 7
    return (today + timedelta(days=days_ahead)).isoformat()


def test_free_plan_booking_limit():
    email = f"booklimit_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={
        "name": "Limit Owner", "email": email, "password": "secret123", "role": "owner"
    })
    assert r.status_code == 200
    token = r.json()["token"]

    biz = requests.post(f"{API}/me/business", headers=auth(token),
                        json={"name": f"LimitBiz {uuid.uuid4().hex[:6]}",
                              "category": "Other", "timezone": "UTC"}).json()
    slug = biz["slug"]

    # Make 7-day availability for current test date
    avail = [{"day_of_week": d, "start_time": "00:00", "end_time": "23:30"} for d in range(7)]
    requests.put(f"{API}/me/business", headers=auth(token),
                 json={"availability": avail})

    svc = requests.post(f"{API}/me/services", headers=auth(token),
                        json={"name": "Quick", "duration_minutes": 30, "price_cents": 100}).json()

    # Use a far-future date to avoid same-month conflicts
    date_str = next_weekday(0)

    successes = 0
    last_status = None
    for i in range(11):
        start_hour = 8 + i  # 30-min slots starting from 08:00, non-overlapping
        slot = f"{start_hour:02d}:00"
        r = requests.post(f"{API}/bookings", json={
            "business_slug": slug,
            "service_id": svc["id"],
            "date": date_str,
            "start_time": slot,
            "guest_name": f"G{i}",
            "guest_email": f"g{i}@example.com",
        })
        last_status = r.status_code
        if r.status_code == 200:
            successes += 1
        else:
            break

    # First 10 should succeed, 11th should be 402
    assert successes == 10, f"Expected 10 successes, got {successes}, last={last_status}"
    assert last_status == 402, f"Expected 402 on 11th, got {last_status}"
