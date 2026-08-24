# ReservePro Test Credentials

## Super Admin
- Email: `superadmin@reservepro.com`
- Password: `superadmin123456`
- Role: `super_admin`

## Owner (demo)
- Email: `admin@reservepro.com`
- Password: `admin123456`
- Role: `owner`
- Plan: `paid` (package_slug=paid)
- Demo business: `/b/acme-salon-spa` (Beauty & Wellness, Brooklyn NY)

## Manager (member of Acme Salon & Spa)
- Email: `jane@acme.com`
- Password: `jane12345`
- Role: `customer` (user) → `manager` (member of Acme Salon & Spa)
- Accepts the magic-link invite flow; `/dashboard` shows Acme with "Your role: manager"

## Viewer (read-only member)
- Email: `testuser@acme.com`
- Password: `pass1234`
- Role: `customer` (user) → `viewer` (member of Acme Salon & Spa)

## Notes
- Additional users via `POST /api/auth/register` (role: `owner` or `customer`)
- Google OAuth via Emergent: no password to manage
- Auth uses httpOnly cookie AND `Authorization: Bearer <token>` from login/register response
- Stripe test card: 4242 4242 4242 4242, any future expiry/CVC, full billing address required
- Resend email key in backend/.env (RESEND_API_KEY); free tier delivers ONLY to iamgideonmario@gmail.com; other recipients log delivery:'failed' in db.mock_emails (expected)

## Auth + invite flow
1. Owner adds staff with email via `POST /api/me/staff` (role: manager/staff/viewer)
2. Owner sends invite via `POST /api/me/staff/{id}/invite` — gets back `invite_link` + mock email
3. Invitee registers an account with the matching email (if not already)
4. Invitee visits `/invite/{token}` while logged in → clicks Accept
5. Invitee's `/auth/me` now includes the business in `memberships` and they can access `/dashboard`

## Permission summary
| Role | Read /me/* | Write /me/* | /me/plan/* |
|---|---|---|---|
| owner | ✓ | ✓ | ✓ |
| manager | ✓ | ✓ | ✗ |
| staff | ✓ | ✗ | ✗ |
| viewer | ✓ | ✗ | ✗ |
