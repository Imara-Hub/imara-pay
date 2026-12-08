# Deploying Imara Pay to production

Two Vercel projects from this repo: **backend** (root directory `backend`, the API) and
**frontend** (root directory `frontend`, the website + the admin app at `/admin`).
Addresses: **`imara-pay.imaracompany.com`** (site + admin) and **`api.pay.imaracompany.com`** (API).
`imaracompany.com` itself stays on the company website project; nothing changes there.

Do the steps in this order. Nothing here needs to be repeated for later deploys except step 1
when a new migration exists, and step 5.

## 1. Database: apply the migrations

From your computer, with the **direct** (not pooled) connection string of the production database:

```bash
DATABASE_URL="<direct connection string>" yarn workspace @imara/backend db:deploy
# first deploy only:
DATABASE_URL="<direct connection string>" yarn workspace @imara/backend db:seed
```

Pending since the last deploy: `admin`, `admin_team`, `admin_qr_login` (the API checks the tables at
the first admin request, so deploy the database **before** the code).

On Supabase, block direct table access from the public API keys (the app uses only the server
connection). In the SQL editor:

```sql
alter table "AdminUser"     enable row level security;
alter table "AdminSession"  enable row level security;
alter table "AdminInvite"   enable row level security;
alter table "AdminQrLogin"  enable row level security;
```

## 2. Create the two Vercel projects (same repo)

Vercel → Add New → Project → import `Imara-Hub/imara-pay` **twice**:

| | Backend project | Frontend project |
|---|---|---|
| Root Directory | `backend` | `frontend` |
| Framework | Other (settings come from `backend/vercel.json`) | Next.js (detected) |
| Install / Build | leave default | leave default |

On **both**, add `ENABLE_EXPERIMENTAL_COREPACK=1` (so Vercel uses Yarn 4.19, pinned in the root
`package.json`) and keep "Include files outside the root directory" **on** (the shared `yarn.lock`).
Every push to `main` then deploys both; a push that only touches one folder can skip the other:
Settings → Git → Ignored Build Step → `git diff --quiet HEAD^ HEAD -- .` (run inside the root directory).

## 2b. Backend project: environment variables

The API refuses to start in production when one is missing or wrong, and lists which.

| Variable | Value |
|---|---|
| `FRONTEND_ORIGIN` | `https://imara-pay.imaracompany.com` (https, no trailing slash) |
| `DATABASE_URL` | the **pooled** connection string |
| `TOTP_ENCRYPTION_KEY` | 32 random bytes, base64: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. Keep it: changing it means every admin sets up the 2-step code again |
| `CRON_SECRET` | 16+ random characters (**new, now required**). Vercel Cron sends it to `/cron/rates`, which refreshes the rate and removes expired sessions / QR codes / old invites |
| `MANUAL_RATE_BIF` | fallback rate, close to the real one (e.g. `6300`) |
| `PAY_WHATSAPP_NUMBER` | digits with country code, e.g. `25779123456` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID` | optional, admin alerts |

## 3. Frontend project: environment variables

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://api.pay.imaracompany.com` (the public site's catalog and order form) |
| `NEXT_PUBLIC_SITE_URL` | `https://imara-pay.imaracompany.com` (links and WhatsApp share text) |
| `ADMIN_ACCESS_KEY` | the admin's access key: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Without it the admin stays locked for everyone |
| `API_URL` | the API address, `https://api.pay.imaracompany.com` (the admin calls it through the site at `/api/admin/*`) |

## 4. Domains

In each new Vercel project → Settings → Domains, add its address:
`imara-pay.imaracompany.com` on the frontend project, `api.pay.imaracompany.com` on the backend project.
The imaracompany.com DNS is at **Cloudflare**. There, add two records:

| Type | Name | Target | Proxy |
|---|---|---|---|
| CNAME | `imara-pay` | the CNAME Vercel shows for the domain (or `cname.vercel-dns.com`) | **DNS only** (grey cloud) |
| CNAME | `api.pay` | same | **DNS only** (grey cloud) |

"DNS only" matters: with the orange cloud Vercel cannot issue the HTTPS certificate, and
Cloudflare would sit between the admin and the API (IP addresses and rate limits get wrong).
Do **not** set a cookie domain: admin sign-ins stay on `imara-pay.imaracompany.com` only, never shared
with the company website.

## 5. Deploy

Redeploy the **backend** first, then the **frontend**.

## 6. Check

1. `https://api.pay.imaracompany.com/health` → `{"ok":true,"db":"ok",…}` (503 means the database is unreachable).
2. `https://imara-pay.imaracompany.com/admin/login` → log in (password + 2-step code).
3. On your phone, open the admin and install it:
   - Android / computers: **Install the app** in the menu (or the browser's install icon).
   - iPhone: Safari → Share → **Add to Home Screen**.
4. Scan to log in: on a computer, login page → **Scan with phone**. In the phone app → **Log in a computer**,
   scan, pick the number shown on the computer.
5. Team → invite someone: the invite panel shows a QR code they can scan to join.

## Admin access (hidden admin)

`/admin` answers "page not found" on any device that hasn't been given access, like any wrong address.
A device gets access, and keeps it 400 days, in one of three ways:

- **Access link**: `https://imara-pay.imaracompany.com/admin#k=<ADMIN_ACCESS_KEY>`. Open it once on the
  device (the key is after the `#`, so it never reaches a server or a log). Keep it in a password manager;
  send it only to people you trust, privately.
- **Invite**: a new member who opens their invite link gets access automatically when they finish signing up.
- **Inside the installed app** (no address bar): the "page not found" screen shows an *Access key* field.

To take access away from every device at once: change `ADMIN_ACCESS_KEY` on Vercel and redeploy the
frontend (members signed in keep working; others need the new link).
The access key only hides the admin: the password and 2-step code are still required.

## Notes

- If something fails, error answers carry a `requestId`; search it in the backend project's Vercel logs.
- The admin app never stores orders, money or login data on the phone: only the app's own files are cached.
- First owner on an empty database: the login page offers a one-time "create the owner account" form,
  or run `ADMIN_EMAIL=… ADMIN_PASSWORD='…' yarn workspace @imara/backend admin:create` against the database.
