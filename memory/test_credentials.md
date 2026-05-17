# ReservePro Test Credentials

These accounts are seeded automatically on backend startup.

## Owner (admin / demo)
- Email: `admin@reservepro.com`
- Password: `admin123456`
- Role: `owner`
- Plan: `paid`

## Notes
- Additional users can be created via `POST /api/auth/register` (role: `owner` or `customer`).
- Google OAuth uses Emergent-managed Google login (no password to manage).

## Auth endpoints
- POST `/api/auth/register`
- POST `/api/auth/login`
- GET `/api/auth/me`
- POST `/api/auth/logout`
- POST `/api/auth/google/session` (Emergent OAuth callback exchange)

## Key flows to test
1. Owner: register → onboarding (create business) → dashboard → add services → set availability → upgrade to paid.
2. Visitor: browse marketplace → open business → pick service → pick date+time → book as guest → land on `/booking/:token` page (reschedule/cancel).
3. Customer (registered): same as visitor but bookings appear at `/my-bookings`.
4. Plan gating: free plan caps at 10 active services + 10 bookings/month; buffer_minutes only saves for `paid` users.
