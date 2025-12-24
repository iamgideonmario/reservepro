# Calendly Clone - Requirements & Architecture

## Original Problem Statement
Build a simple yet elegant Calendly app for booking and reservation with:
- Multi-user system (multiple hosts can create their own booking pages)
- Multiple meeting durations (15min, 30min, 60min)
- Recurring availability patterns
- Email confirmations (**mocked** for now)
- No authentication needed

## Architecture

### Backend (FastAPI + MongoDB)
- **Models**: Host, Booking, AvailabilitySlot, EmailMock
- **Endpoints**:
  - `/api/hosts` - CRUD for hosts
  - `/api/hosts/{id}/availability` - Set recurring availability
  - `/api/hosts/{id}/available-slots` - Get available time slots for a date
  - `/api/bookings` - Create and manage bookings
  - `/api/mock-emails` - View sent emails (for testing)

### Frontend (React + Shadcn UI)
- **Routes**:
  - `/` - Landing page with hero and features
  - `/dashboard` - Host management and booking view
  - `/book/:slug` - Public booking page for guests
  - `/confirmation/:bookingId` - Booking confirmation

### Key Features Implemented
1. ✅ Multi-user host creation with unique URL slugs
2. ✅ Recurring availability patterns (weekdays/times)
3. ✅ Multiple meeting durations (15/30/60 min)
4. ✅ Calendar-based date selection
5. ✅ Time slot selection based on availability
6. ✅ Guest booking form with notes
7. ✅ Booking confirmation page
8. ✅ Host dashboard with booking management
9. ✅ Cancel booking functionality
10. ✅ **Mocked** email notifications (stored in DB)

## Next Action Items
1. Integrate real email service (Resend/SendGrid) when API key is available
2. Add timezone support for hosts
3. Add buffer time between meetings
4. Implement rescheduling feature
5. Add Google Calendar integration
6. Add meeting reminders

## Tech Stack
- Backend: FastAPI, Motor (async MongoDB), Pydantic
- Frontend: React, React Router, Shadcn UI, Tailwind CSS, Lucide Icons
- Database: MongoDB
