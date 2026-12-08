# Imara Pay

Pay international subscriptions (ChatGPT, Claude, Netflix, Spotify…) in BIF.
The full brief is in [`imara-pay-build-prompt.md`](./imara-pay-build-prompt.md).

## Layout

| Folder      | What                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------- |
| `backend/`  | Express + TypeScript REST API: Prisma, pricing, rate job, admin auth, uploads, notifications.     |
| `frontend/` | Next.js (App Router) + Chakra UI v3: public site (fr default, en) and admin UI. No secrets here. |

Shared Zod schemas live in `backend/src/contracts/` and are imported by the frontend as
`@imara/backend/contracts` (Yarn workspaces). Only Zod and types may go in that folder.

## Run locally

Requires Node 20+ and Yarn 4 (`corepack enable` picks the version pinned in `package.json`).

```bash
yarn install                                  # installs both workspaces
cp backend/.env.example backend/.env          # then edit
cp frontend/.env.example frontend/.env.local  # then edit

# Database: Prisma's built-in local Postgres (no Docker needed)
yarn workspace @imara/backend db:local    # starts it in the background (ports 51214/51215)
yarn workspace @imara/backend db:migrate  # creates the tables
yarn workspace @imara/backend db:seed     # loads the service catalog + default settings
yarn workspace @imara/backend db:studio   # browse/edit the data in the browser

yarn dev:backend    # http://localhost:4000/health
yarn dev:frontend   # http://localhost:3000 (fr) and /en
yarn test           # backend unit tests
yarn typecheck      # both workspaces
```

Add a package to one side: `yarn workspace @imara/backend add <pkg>` or `yarn workspace @imara/frontend add <pkg>`.

## Hosting

Step-by-step production checklist: [DEPLOY.md](DEPLOY.md).

Two Vercel projects from this repo (root directories `backend` and `frontend`).
Database: Neon (PostgreSQL). Set `DATABASE_URL` (pooled string) on the backend project, and apply
migrations from your machine with the direct string: `DATABASE_URL="<direct>" yarn workspace @imara/backend db:deploy`,
then `db:seed` once.
Domains (subdomains of imaracompany.com, which already serves the company website): `imara-pay.imaracompany.com` → frontend, `api.pay.imaracompany.com` → backend.

## Admin

The admin is at `/admin` on the website (it calls the API through the site: `/api/admin/*`).
Login = email + password + a 6-digit code from an authenticator app (set up on the first login).
On a computer, a member can instead **scan a QR code** with the admin app on their signed-in phone
and pick the number shown on the computer (`backend/src/routes/admin/qrLogin.ts`).
The admin is an **installable app** (PWA: `frontend/public/admin.webmanifest`, `admin-sw.js`);
it never caches API answers. Invites show a QR code the new member can scan to join.

- Backend env (required in production): `TOTP_ENCRYPTION_KEY`, 32 random bytes in base64:
  `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
- Frontend env: `API_URL` (or `NEXT_PUBLIC_API_URL`) = the API address, used to forward `/api/admin/*`.
- Create the admin account (or change its password) against the right database:
  `ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='long passphrase' yarn workspace @imara/backend admin:create`
  Add `ADMIN_RESET_2FA=1` after losing the phone with the authenticator app.
- Admin tests use a separate local database: `backend/.env.test` (`TEST_DATABASE_URL`).
