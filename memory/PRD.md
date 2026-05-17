# ReservePro — Product Requirements

## Original problem statement
Build a simple yet elegant Calendly app clone for booking and reservation.

## Evolved scope (current)
A full **booking marketplace platform**:
- Business owners register, build profiles, and take bookings
- Visitors browse the marketplace, pick a service, and book as guest (optional sign-up after)
- Free / Paid plans with monthly limits and feature gating
- **Phase A — Admin foundation** (NEW):
  - Super Admin & Admin roles with granular permissions
  - Dynamic Packages CRUD (Free/Paid system + custom Bronze/Silver/Gold)
  - Banner/Ads management (homepage top, sidebar, between cards, business page)
  - Editable site settings (hero text, tagline, primary color, footer, featured categories)
  - Super admin can override any business's package

## User personas
- **Super Admin** — owner of the platform; manages packages, banners, site settings, admins, businesses
- **Admin** — limited admin; permissions granted by super admin
- **Business Owner** — runs a business; manages profile, services, availability, bookings
- **Customer / Visitor** — books services; optional account post-booking

## Architecture
- Backend: FastAPI + MongoDB (Motor), single `server.py`, modular by section
- Auth: JWT (cookies + Bearer) + Emergent Google OAuth (unified `users` collection)
- Object storage: Emergent Object Storage (profile photos, banner images)
- Frontend: React + Tailwind + Shadcn UI + lucide-react icons + Sonner toasts
- Routing: `react-router-dom@7`

## Key collections
- `users` — user_id, email, password_hash, name, role, package_slug, plan, permissions, auth_provider
- `businesses` — id, owner_id, slug, name, description, category, location, timezone, photo_path, availability, plan, package_slug, custom_branding
- `services` — id, business_id, name, description, duration_minutes, price_cents, currency, category, buffer_minutes, is_active
- `bookings` — id, business_id, service_id, customer_user_id, guest info, date, start_time, end_time, status, manage_token, buffer_minutes, price_cents
- `packages` — id, slug, name, monthly_price_cents, max_services, max_bookings_per_month, features{}, hide_powered_by, show_ads_on_business_page, is_system, is_active, sort_order
- `banners` — id, title, link_url, placement, target_audience, image_path, is_active, sort_order
- `site_settings` — singleton id="site_settings"
- `user_sessions` — Google OAuth session tokens
- `mock_emails` — fake confirmations

## Seeded accounts (`/app/memory/test_credentials.md`)
- **Super Admin**: `superadmin@reservepro.com / superadmin123456`
- **Owner (demo)**: `admin@reservepro.com / admin123456` (on Paid)
- Demo business: `/b/acme-salon-spa` (Beauty & Wellness, Brooklyn NY, 3 services)

## Key endpoints
**Public**: `/api/marketplace/*`, `/api/site/settings`, `/api/site/banners`, `/api/site/packages`, `/api/bookings` (create), `/api/bookings/manage/{token}` (cancel/reschedule), `/api/auth/*`
**Owner**: `/api/me/business`, `/api/me/services`, `/api/me/bookings`, `/api/me/stats`, `/api/me/plan/upgrade`
**Admin**: `/api/admin/{users, admins, packages, banners, businesses, settings, stats, me}`

## Completed
### 2026-05-17 — Marketplace foundation
- Multi-user auth (JWT + Emergent Google), marketplace browse, services, weekly availability, guest booking, cancel/reschedule via manage_token, profile photos (Emergent storage), Free/Paid plans with mocked Stripe upgrade.
- 30 backend tests passing (`/app/backend/tests/test_reservepro.py`, `test_free_booking_limit.py`).

### 2026-05-17 — Phase A: Admin foundation
- Super Admin + Admin roles with permission flags (`manage_users`, `manage_packages`, `manage_banners`, `manage_settings`, `manage_businesses`)
- Dynamic Packages model (Free/Paid as system, plus custom packages); package-driven limit enforcement replaces hardcoded constants
- Banner CRUD with image upload + placements (homepage_top, homepage_sidebar, between_cards, business_page)
- Site settings (hero title, subtitle, tagline, primary color, footer, featured categories)
- Super Admin Console at `/admin` with 5 tabs (Packages, Banners, Businesses, Site settings, Admins)
- Marketplace homepage renders top banner strip, sidebar banner, and interleaved ad cards (every 4 businesses)
- Free businesses show ads on their public business page; Paid hides them
- 24 new admin-focused tests passing (`/app/backend/tests/test_admin_phase_a.py`)

## Backlog
### Phase B (next)
- **Staff management** for businesses: add staff members, assign roles (Owner/Manager/Staff/Read-only)
- **Optional pricing** per service: toggle "Show price" vs "Price on request"
- **Staff assignment to services** + staff picker in booking flow
- Multi-staff slot availability (per staff, not just business-wide)

### Phase C
- Replace mocked Stripe upgrade with real Stripe Checkout
- Real email (SendGrid / Resend)
- Google Calendar / Outlook `.ics` invites
- Zoom / Google Meet auto-generated meeting links
- Customer reviews & ratings on businesses
- Custom branding theme override (primary color per-business for paid)
- Analytics dashboard upgrades (charts, busiest hours, repeat customers)

## Known caveats
- Stripe upgrade is **mocked** (`POST /api/me/plan/upgrade` simply sets `plan=paid`)
- Email confirmations are **mocked** to `db.mock_emails`
- Frontend reads user via cookie (httpOnly samesite=none secure) AND localStorage Bearer token fallback (for iframe preview environments)
