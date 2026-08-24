# ReservePro — Product Requirements

## Original problem statement
Build a simple yet elegant Calendly app clone for booking and reservation.

## Current scope — full booking marketplace platform with admin foundation, team logins, and per-staff scheduling.

## User personas
- **Super Admin** — platform owner; manages packages, banners, settings, admins, businesses
- **Admin** — granular permissions assigned by super admin
- **Business Owner** — runs a business; manages profile, services, availability, bookings, staff
- **Business Member** (manager / staff / viewer) — invited via magic link; role-gated access
- **Customer / Visitor** — books services; optional account post-booking

## Architecture
- Backend: FastAPI + MongoDB (Motor), single `server.py`
- Auth: JWT (cookies + Bearer) + Emergent Google OAuth (unified users)
- Object storage: Emergent Object Storage (business photos, banner images)
- Frontend: React + Tailwind + Shadcn UI + lucide-react + Sonner

## Key collections
- `users` — role (super_admin/admin/owner/customer), package_slug, plan, permissions, auth_provider
- `businesses` — owner_id, slug, name, description, category, timezone, photo_path, availability, plan
- `services` — name, duration_minutes, price_cents, price_visible, buffer_minutes, staff_ids[], is_active
- `bookings` — service_id, staff_id, staff_name, customer_user_id, guest info, date/time, status, manage_token
- `packages` — slug, name, monthly_price_cents, max_services, max_bookings_per_month, features{buffer_time,multi_staff,custom_branding,analytics,integrations}, hide_powered_by, show_ads_on_business_page
- `banners` — title, link_url, placement, target_audience, image_path, is_active
- `site_settings` — singleton (hero, tagline, primary_color, etc.)
- `staff` — business_id, name, email, role (owner/manager/staff/viewer), position, user_id, invite_token, invite_expires_at, accepted_at, is_active

## Seeded accounts (`/app/memory/test_credentials.md`)
- **Super Admin**: `superadmin@reservepro.com / superadmin123456`
- **Owner demo**: `admin@reservepro.com / admin123456` (Paid plan)
- **Member demo (manager)**: `jane@acme.com / jane12345`
- Demo business `/b/acme-salon-spa` (5 services incl. Bridal Package with hidden price)

## Key endpoints (new in this slice)
- `POST /api/me/staff/{id}/invite` — generate magic link, mock-email it
- `GET /api/staff/invite/{token}` — preview invite (public)
- `POST /api/staff/invite/{token}/accept` — auth required; matches user email; links membership
- `GET /api/auth/me` now includes `memberships: [{business_slug, business_name, role, position}]`
- `GET /api/marketplace/businesses/{slug}` now includes `staff: [...]`
- `GET /api/marketplace/businesses/{slug}/available-slots?staff_id=` filters by staff
- `POST /api/bookings` accepts `staff_id`

## Completed
### 2026-05-17 — Marketplace foundation (30 tests)
- Auth (JWT + Google), marketplace, services, availability, guest bookings, manage_token, profile photos, Free/Paid plans, mocked Stripe.

### 2026-05-17 — Phase A: Admin foundation (24 tests)
- Super Admin + Admin roles with permissions; dynamic Packages CRUD; Banner system; site settings; Super Admin Console at `/admin`; per-business package override.

### 2026-05-17 — Phase B-1: Staff directory + optional pricing (12 tests)
- Staff CRUD with 4 roles; multi_staff package gating; service `price_visible` toggle with "Price on request" display.

### 2026-05-18 — Phase B-2: Staff logins + Service-staff assignment
- Magic-link invites for staff; `/auth/me` returns memberships; member-aware /me/* endpoints with role-gated writes (owner/manager = write, staff/viewer = read).
- New `/invite/:token` AcceptInvite page.
- Service.staff_ids[] multi-select in dashboard.
- Customer booking shows "Who'd you like to see?" picker; slot availability respects chosen staff; booking record persists staff_id + staff_name.
- `/dashboard` now works for both owners and members; manager-role shown in header badge.

### 2026-06 — Location-based recommendations
- Businesses auto-geocoded via free Nominatim/OSM (no key); coords cached in `db.geocode_cache`; startup backfill task (1.1s rate limit).
- `businesses` now store `lat`/`lng`; geocode runs on create + on location change.
- `GET /api/marketplace/recommendations?lat&lng&limit&max_km=150` — nearest businesses with `distance_km`.
- `GET /api/marketplace/businesses` accepts optional `lat/lng` → adds `distance_km`, sorts nearest-first.
- Marketplace: browser GPS prompt (graceful fallback + "Try again" if denied), "Near you" section (data-testid `near-you-section`), green distance badges on all cards (`distance-badge-{slug}`).

### 2026-06 — Phase C: Featured spotlight, real Stripe, reviews, radius filter
- **Stripe (claimable sandbox, Flow A)**: `POST /api/payments/checkout` ({item_type: plan|featured}), `GET /api/payments/status/{session_id}` (poll + Stripe-retrieve fallback + idempotent fulfillment), webhook `/api/stripe/webhook`. Keys in backend/.env. Verified E2E with test card 4242… → payment/success page → fulfillment applied. Note: `StripeObject.metadata` needs `.to_dict().get()` (fixed).
- **Featured promotion**: business pays featured_price_cents (site_settings, default $49/30d, admin-editable in Site settings tab); gold ribbon + pinned first in marketplace; extension stacks days; admin manual toggle `PUT /api/admin/businesses/{slug}/featured`; owner dashboard FeaturedPanel in Plan tab.
- **Reviews**: `POST /api/bookings/manage/{token}/review` (1-5 + comment, one per booking, no cancelled); reviews/avg_rating/review_count on business detail + listings; star form on ManageBooking page; reviews section on public business page.
- **Radius filter**: slider (5-500 km) on Near You section wired to `max_km`.
- Mock plan upgrade endpoint removed; upgrade now goes through real Stripe checkout (subscription mode).
- Cleaned 37 leftover test businesses from DB.
- Stripe onboarding: user can claim sandbox account (see chat for onboarding link).

### 2026-06 — Phase D: Real emails, calendar invites, review replies, payments history
- **Resend emails** (RESEND_API_KEY in backend/.env, sender onboarding@resend.dev): booking confirmations (with .ics attachment), cancellations, reschedules (updated .ics), staff invites, password resets. All emails logged to `db.mock_emails` with `delivery` status; sending is best-effort (never breaks the flow). LIMITATION: Resend free tier delivers only to the Resend account owner email (iamgideonmario@gmail.com) until a domain is verified in Resend → Domains.
- **Calendar invites**: `build_booking_ics()` (timezone-aware via viewer_timezone), `GET /api/bookings/manage/{token}/calendar.ics` download, "Add to calendar" button on booking page.
- **Review replies**: `GET /api/me/reviews`, `POST /api/me/reviews/{id}/reply` (owner/manager only, viewer 403); owner dashboard Reviews tab with reply UI; public page shows "Response from {business}" green box.
- **Payments history**: `GET /api/me/payments`; owner dashboard Payments tab with status badges + receipt dialog.
- Testing: iteration_7 — 100% pass (frontend + spot checks).

## Backlog
### Phase C
- Real Stripe Checkout (replace mock)
- Real email (SendGrid / Resend)
- Google Calendar / Outlook `.ics` invites
- Zoom / Google Meet auto-link generation
- Customer reviews & ratings
- Custom branding theme per paid business
- Advanced analytics charts
- **Featured promotion** — paid spotlight that pins a business to top of marketplace (pre-approved, queued for next session)
- Per-staff availability override
- "Forgot password" flow

## Known caveats
- Stripe upgrade is **mocked**.
- Email confirmations are **mocked** to `db.mock_emails`.
- Staff/viewer roles have read-only access via UI (backend gate via require_write_role).
- Owner-only endpoints: `/api/me/plan/upgrade`, `/api/me/plan/cancel`.
- Frontend uses httpOnly cookie + localStorage Bearer fallback (iframe-safe).
