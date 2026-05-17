# ReservePro — Product Requirements

## Original problem statement
Build a simple yet elegant Calendly app clone for booking and reservation.

## Evolved scope
A full **booking marketplace platform**:
- Business owners register, build profiles, take bookings
- Visitors browse marketplace, book as guest (optional sign-up after)
- Free / Paid plans with package-driven limits & features
- Super admin platform console
- Team / staff management with role-based directory

## User personas
- **Super Admin** — platform owner; manages packages, banners, settings, admins, businesses
- **Admin** — granular permissions assigned by super admin
- **Business Owner** — manages business, services, availability, bookings, staff
- **Customer / Visitor** — books services; optional account post-booking

## Architecture
- Backend: FastAPI + MongoDB (Motor), single `server.py` modularized by section
- Auth: JWT (cookies + Bearer) + Emergent Google OAuth (unified `users` collection)
- Object storage: Emergent Object Storage (business photos, banner images)
- Frontend: React + Tailwind + Shadcn UI + lucide-react + Sonner
- Routing: `react-router-dom@7`

## Key collections
- `users` — user_id, email, password_hash, name, role (super_admin/admin/owner/customer), package_slug, plan, permissions, auth_provider
- `businesses` — id, owner_id, slug, name, description, category, location, timezone, photo_path, availability, plan, package_slug
- `services` — id, business_id, name, description, duration_minutes, price_cents, currency, category, buffer_minutes, is_active, **price_visible**
- `bookings` — id, business_id, service_id, customer_user_id, guest info, date, start_time, end_time, status, manage_token
- `packages` — slug, name, monthly_price_cents, max_services, max_bookings_per_month, features{buffer_time,multi_staff,custom_branding,analytics,integrations}, hide_powered_by, show_ads_on_business_page, is_system, is_active, sort_order
- `banners` — id, title, link_url, placement, target_audience, image_path, is_active, sort_order
- `site_settings` — singleton
- **`staff` — id, business_id, name, email, role (owner/manager/staff/viewer), position, is_active**
- `user_sessions`, `mock_emails`

## Seeded accounts (`/app/memory/test_credentials.md`)
- **Super Admin**: `superadmin@reservepro.com / superadmin123456`
- **Owner demo**: `admin@reservepro.com / admin123456` (Paid plan)
- Demo business `/b/acme-salon-spa` (3 services + Bridal Package with hidden price)

## Key endpoints
- Public: `/api/marketplace/*`, `/api/site/{settings,banners,packages}`, `/api/bookings`, `/api/bookings/manage/{token}`
- Owner: `/api/me/{business,services,bookings,stats,staff,plan/*}`, `/api/me/business/photo`
- Admin: `/api/admin/{users,admins,packages,banners,businesses,settings,stats,me}`

## Completed
### 2026-05-17 — Marketplace foundation
- Multi-user auth (JWT + Emergent Google), marketplace browse, services, weekly availability, guest booking, cancel/reschedule via manage_token, profile photos, Free/Paid plans with mocked Stripe upgrade. 30 backend tests.

### 2026-05-17 — Phase A: Admin foundation
- Super Admin + Admin roles with permission flags; dynamic Packages CRUD; Banner CRUD with image uploads + multiple placements; editable site settings; Super Admin Console at `/admin`; per-business package override. 24 new tests.

### 2026-05-17 — Phase B (partial): Staff directory + optional pricing
- Staff CRUD with 4 roles (Owner/Manager/Staff/Viewer); gated by package `multi_staff` feature flag (Free = 1 staff max). Staff are directory records with name/email/position/role/is_active (no logins yet — surfaced via "Staff logins coming soon" UI hint).
- Optional pricing: `price_visible` toggle on services. Off → "Price on request" displayed in dashboard, public business page, booking button, and confirmation dialog. Backfill: legacy services default to `price_visible=true`.

## Backlog
### Phase B continuation
- **Staff logins**: invite flow (email + magic link / set password), staff sees their assigned business in dashboard with role-gated permissions
- Assign staff to services + staff-picker in customer booking flow
- Per-staff availability override

### Phase C
- Real Stripe Checkout (replace mock)
- Real email integration (SendGrid / Resend)
- Google Calendar / Outlook `.ics` invites
- Zoom / Google Meet auto-link generation
- Customer reviews & ratings
- Custom branding theme per paid business (primary color, logo)
- Advanced analytics charts (busiest hours, repeat customers, revenue trends)
- Featured listing slot (paid promotion within marketplace)

## Known caveats
- Stripe upgrade is **mocked** (`POST /api/me/plan/upgrade` just sets `plan=paid`).
- Email confirmations are **mocked** to `db.mock_emails`.
- Staff records do NOT yet have authentication / login capability — only directory + role tagging.
- Frontend reads user via httpOnly cookie AND localStorage Bearer fallback (handles iframe preview env where 3rd-party cookies are blocked).
