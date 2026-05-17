# ReservePro Test Credentials

## Super Admin
- Email: `superadmin@reservepro.com`
- Password: `superadmin123456`
- Role: `super_admin`
- All admin permissions granted

## Owner (demo)
- Email: `admin@reservepro.com`
- Password: `admin123456`
- Role: `owner`
- Plan: `paid` (package_slug=paid)
- Demo business: `/b/acme-salon-spa` (Acme Salon & Spa, Beauty & Wellness, Brooklyn NY, 3 services)

## Notes
- Additional users via `POST /api/auth/register` (role: `owner` or `customer`)
- Google OAuth via Emergent: no password to manage
- Auth uses both httpOnly cookies AND `Authorization: Bearer <token>` from `/api/auth/login`/`/api/auth/register` response

## Auth endpoints
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `POST /api/auth/google/session`

## Admin endpoints
- `GET /api/admin/me`
- `GET /api/admin/stats`
- `GET|POST|PUT|DELETE /api/admin/packages`
- `GET|POST|PUT|DELETE /api/admin/banners`
- `POST /api/admin/banners/{id}/photo`
- `GET|PUT /api/admin/settings`
- `GET /api/admin/businesses`, `PUT /api/admin/businesses/{slug}/package`
- `GET /api/admin/users`
- `POST|PUT|DELETE /api/admin/admins/...` (super_admin only)

## Required permission per endpoint
- `manage_users` → /api/admin/users
- `manage_packages` → /api/admin/packages*
- `manage_banners` → /api/admin/banners*
- `manage_settings` → /api/admin/settings
- `manage_businesses` → /api/admin/businesses*

## Key flows to test
1. Super admin login → /admin → CRUD packages, banners, site settings, admins.
2. Owner: register → onboarding → services → set availability → bookings.
3. Visitor: marketplace → /b/{slug} → guest booking → /booking/{token} (cancel/reschedule).
4. Customer (registered): bookings appear at /my-bookings.
5. Package-driven enforcement: free plan caps active services and monthly bookings; super admin can promote a business via package override.
