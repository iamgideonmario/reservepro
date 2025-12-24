from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, time
import re

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# ============== MODELS ==============

class AvailabilitySlot(BaseModel):
    day_of_week: int  # 0=Monday, 6=Sunday
    start_time: str  # "09:00"
    end_time: str    # "17:00"

class Host(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    email: str
    slug: str  # Unique URL slug
    bio: Optional[str] = ""
    meeting_durations: List[int] = [15, 30, 60]  # minutes
    timezone: str = "UTC"
    availability: List[AvailabilitySlot] = []
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class HostCreate(BaseModel):
    name: str
    email: str
    slug: str
    bio: Optional[str] = ""
    meeting_durations: List[int] = [15, 30, 60]
    timezone: str = "UTC"

class HostUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    bio: Optional[str] = None
    meeting_durations: Optional[List[int]] = None
    timezone: Optional[str] = None

class AvailabilityUpdate(BaseModel):
    availability: List[AvailabilitySlot]

class Booking(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    host_id: str
    guest_name: str
    guest_email: str
    date: str  # "2024-01-15"
    start_time: str  # "10:00"
    duration: int  # minutes
    notes: Optional[str] = ""
    status: str = "confirmed"  # confirmed, cancelled
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class BookingCreate(BaseModel):
    host_id: str
    guest_name: str
    guest_email: str
    date: str
    start_time: str
    duration: int
    notes: Optional[str] = ""

class EmailMock(BaseModel):
    to: str
    subject: str
    body: str
    sent_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# ============== HELPER FUNCTIONS ==============

def slugify(text: str) -> str:
    """Convert text to URL-friendly slug"""
    text = text.lower().strip()
    text = re.sub(r'[^\w\s-]', '', text)
    text = re.sub(r'[-\s]+', '-', text)
    return text

async def mock_send_email(to: str, subject: str, body: str):
    """Mock email sending - stores in DB for verification"""
    email_doc = {
        "id": str(uuid.uuid4()),
        "to": to,
        "subject": subject,
        "body": body,
        "sent_at": datetime.now(timezone.utc).isoformat()
    }
    await db.mock_emails.insert_one(email_doc)
    logging.info(f"[MOCK EMAIL] To: {to}, Subject: {subject}")
    return email_doc

# ============== HOST ROUTES ==============

@api_router.get("/")
async def root():
    return {"message": "Calendly Clone API"}

@api_router.post("/hosts", response_model=Host)
async def create_host(input: HostCreate):
    # Check if slug is unique
    existing = await db.hosts.find_one({"slug": input.slug}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Slug already exists")
    
    host_obj = Host(**input.model_dump())
    doc = host_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.hosts.insert_one(doc)
    return host_obj

@api_router.get("/hosts", response_model=List[Host])
async def get_hosts():
    hosts = await db.hosts.find({}, {"_id": 0}).to_list(100)
    for host in hosts:
        if isinstance(host.get('created_at'), str):
            host['created_at'] = datetime.fromisoformat(host['created_at'])
    return hosts

@api_router.get("/hosts/{host_id}", response_model=Host)
async def get_host(host_id: str):
    host = await db.hosts.find_one({"id": host_id}, {"_id": 0})
    if not host:
        raise HTTPException(status_code=404, detail="Host not found")
    if isinstance(host.get('created_at'), str):
        host['created_at'] = datetime.fromisoformat(host['created_at'])
    return host

@api_router.get("/hosts/slug/{slug}", response_model=Host)
async def get_host_by_slug(slug: str):
    host = await db.hosts.find_one({"slug": slug}, {"_id": 0})
    if not host:
        raise HTTPException(status_code=404, detail="Host not found")
    if isinstance(host.get('created_at'), str):
        host['created_at'] = datetime.fromisoformat(host['created_at'])
    return host

@api_router.put("/hosts/{host_id}", response_model=Host)
async def update_host(host_id: str, input: HostUpdate):
    host = await db.hosts.find_one({"id": host_id}, {"_id": 0})
    if not host:
        raise HTTPException(status_code=404, detail="Host not found")
    
    update_data = {k: v for k, v in input.model_dump().items() if v is not None}
    if update_data:
        await db.hosts.update_one({"id": host_id}, {"$set": update_data})
    
    updated = await db.hosts.find_one({"id": host_id}, {"_id": 0})
    if isinstance(updated.get('created_at'), str):
        updated['created_at'] = datetime.fromisoformat(updated['created_at'])
    return updated

@api_router.delete("/hosts/{host_id}")
async def delete_host(host_id: str):
    result = await db.hosts.delete_one({"id": host_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Host not found")
    # Also delete associated bookings
    await db.bookings.delete_many({"host_id": host_id})
    return {"message": "Host deleted successfully"}

# ============== AVAILABILITY ROUTES ==============

@api_router.put("/hosts/{host_id}/availability")
async def update_availability(host_id: str, input: AvailabilityUpdate):
    host = await db.hosts.find_one({"id": host_id}, {"_id": 0})
    if not host:
        raise HTTPException(status_code=404, detail="Host not found")
    
    availability_dicts = [slot.model_dump() for slot in input.availability]
    await db.hosts.update_one(
        {"id": host_id}, 
        {"$set": {"availability": availability_dicts}}
    )
    return {"message": "Availability updated successfully"}

@api_router.get("/hosts/{host_id}/available-slots")
async def get_available_slots(host_id: str, date: str):
    """Get available time slots for a specific date"""
    host = await db.hosts.find_one({"id": host_id}, {"_id": 0})
    if not host:
        raise HTTPException(status_code=404, detail="Host not found")
    
    # Parse the date to get day of week
    target_date = datetime.strptime(date, "%Y-%m-%d")
    day_of_week = target_date.weekday()  # 0=Monday, 6=Sunday
    
    # Find availability for this day
    available_windows = []
    for slot in host.get('availability', []):
        if slot['day_of_week'] == day_of_week:
            available_windows.append({
                'start': slot['start_time'],
                'end': slot['end_time']
            })
    
    # Get existing bookings for this date
    existing_bookings = await db.bookings.find(
        {"host_id": host_id, "date": date, "status": "confirmed"},
        {"_id": 0}
    ).to_list(100)
    
    booked_times = set()
    for booking in existing_bookings:
        start_hour, start_min = map(int, booking['start_time'].split(':'))
        duration = booking['duration']
        current = start_hour * 60 + start_min
        end = current + duration
        while current < end:
            booked_times.add(f"{current // 60:02d}:{current % 60:02d}")
            current += 15  # Check in 15-min increments
    
    # Generate available slots
    available_slots = []
    for window in available_windows:
        start_h, start_m = map(int, window['start'].split(':'))
        end_h, end_m = map(int, window['end'].split(':'))
        
        current = start_h * 60 + start_m
        end = end_h * 60 + end_m
        
        while current < end:
            slot_time = f"{current // 60:02d}:{current % 60:02d}"
            if slot_time not in booked_times:
                available_slots.append(slot_time)
            current += 15  # 15-minute intervals
    
    return {
        "date": date,
        "day_of_week": day_of_week,
        "available_slots": available_slots,
        "meeting_durations": host.get('meeting_durations', [15, 30, 60])
    }

# ============== BOOKING ROUTES ==============

@api_router.post("/bookings", response_model=Booking)
async def create_booking(input: BookingCreate):
    # Verify host exists
    host = await db.hosts.find_one({"id": input.host_id}, {"_id": 0})
    if not host:
        raise HTTPException(status_code=404, detail="Host not found")
    
    # Check if duration is allowed
    if input.duration not in host.get('meeting_durations', [15, 30, 60]):
        raise HTTPException(status_code=400, detail="Invalid meeting duration")
    
    # Check if slot is still available
    start_h, start_m = map(int, input.start_time.split(':'))
    start_mins = start_h * 60 + start_m
    
    existing = await db.bookings.find(
        {"host_id": input.host_id, "date": input.date, "status": "confirmed"},
        {"_id": 0}
    ).to_list(100)
    
    for booking in existing:
        b_start_h, b_start_m = map(int, booking['start_time'].split(':'))
        b_start = b_start_h * 60 + b_start_m
        b_end = b_start + booking['duration']
        
        new_end = start_mins + input.duration
        
        # Check for overlap
        if not (new_end <= b_start or start_mins >= b_end):
            raise HTTPException(status_code=400, detail="Time slot is no longer available")
    
    booking_obj = Booking(**input.model_dump())
    doc = booking_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.bookings.insert_one(doc)
    
    # Send mock email confirmation
    end_mins = start_mins + input.duration
    end_time = f"{end_mins // 60:02d}:{end_mins % 60:02d}"
    
    await mock_send_email(
        to=input.guest_email,
        subject=f"Booking Confirmed with {host['name']}",
        body=f"Your {input.duration}-minute meeting with {host['name']} is confirmed for {input.date} at {input.start_time}-{end_time}."
    )
    
    await mock_send_email(
        to=host['email'],
        subject=f"New Booking from {input.guest_name}",
        body=f"{input.guest_name} ({input.guest_email}) has booked a {input.duration}-minute meeting on {input.date} at {input.start_time}."
    )
    
    return booking_obj

@api_router.get("/bookings/host/{host_id}", response_model=List[Booking])
async def get_host_bookings(host_id: str):
    bookings = await db.bookings.find(
        {"host_id": host_id},
        {"_id": 0}
    ).sort("date", 1).to_list(100)
    
    for booking in bookings:
        if isinstance(booking.get('created_at'), str):
            booking['created_at'] = datetime.fromisoformat(booking['created_at'])
    return bookings

@api_router.get("/bookings/{booking_id}", response_model=Booking)
async def get_booking(booking_id: str):
    booking = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if isinstance(booking.get('created_at'), str):
        booking['created_at'] = datetime.fromisoformat(booking['created_at'])
    return booking

@api_router.put("/bookings/{booking_id}/cancel")
async def cancel_booking(booking_id: str):
    booking = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    await db.bookings.update_one(
        {"id": booking_id},
        {"$set": {"status": "cancelled"}}
    )
    
    # Send cancellation email
    host = await db.hosts.find_one({"id": booking['host_id']}, {"_id": 0})
    if host:
        await mock_send_email(
            to=booking['guest_email'],
            subject=f"Booking Cancelled with {host['name']}",
            body=f"Your booking on {booking['date']} at {booking['start_time']} has been cancelled."
        )
    
    return {"message": "Booking cancelled successfully"}

# ============== MOCK EMAIL ROUTES (for testing) ==============

@api_router.get("/mock-emails")
async def get_mock_emails():
    emails = await db.mock_emails.find({}, {"_id": 0}).sort("sent_at", -1).to_list(50)
    return emails

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
