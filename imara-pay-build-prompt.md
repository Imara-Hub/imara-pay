You're an engineer — a senior full-stack engineer. Build the Imara Pay web app with me in this workspace, step by step.

# 1. What Imara Pay is
Imara Pay lets customers in Burundi pay in BIF (Burundian franc) for international subscriptions they can't pay for directly (ChatGPT Plus/Go, Claude Pro, Netflix, Spotify, other apps and in-app payments). The customer pays us locally (Lumicash, EcoCash, bank transfer) and we activate the subscription on the customer's OWN account.

Rule: the public site shows only (a) the services, (b) what the customer must send for each service, and (c) the BIF price. It must NEVER explain how we pay providers, our exchange rate, our costs or our margin.

# 2. Tech stack (use exactly this)
- Next.js (App Router) + TypeScript, one project for public site, admin and API
- Chakra UI for all UI (latest version; follow its current setup docs for the App Router)
- Prisma + PostgreSQL (Supabase or Neon)
- Zod for all input validation (shared between client and server)
- Auth.js (NextAuth) for ADMIN ONLY, with 2FA (TOTP). Customers do not log in in phase 1.
- Private file storage for payment screenshots (Supabase Storage or Cloudflare R2), served only via short-lived signed URLs to admin
- Vercel hosting + Vercel Cron for scheduled jobs
- Notifications to admin: Telegram bot (env-configured); customers: prefilled WhatsApp (wa.me) links for now
- Environment variables in `.env.example`; never hardcode secrets

# 3. Public pages
1. Home: hero, list of services, trust points (account stays in your name, we never ask for your password, prices in BIF), WhatsApp button, short FAQ.
2. Services & prices: each service card shows plans, BIF price, "What you need to send" checklist, and "Prices updated today at HH:MM". Do NOT show the rate.
3. Order form (dynamic): fields are generated from the selected service's checklist (text / url / id / email). Always add: full name, WhatsApp number (+257 format), payment method. Never render a password field; reject any field label/value that looks like a password.
4. Order confirmation: shows order code (e.g. IP-0001), locked price, "price valid until HH:MM", our Lumicash/EcoCash numbers and the exact amount, then a form for the transaction reference + optional screenshot upload.
5. Order status page: lookup by order code + phone number. Shows status only.
6. FAQ + contact.

Mobile-first. Most customers are on phones with slow connections — keep pages light.

# 4. Admin (protected, /admin)
- Orders dashboard: filter by status, search by code/phone, order detail (checklist answers, payment reference, screenshot via signed URL), one-click status changes, internal notes field (activation notes live ONLY here).
- Services editor: create/edit services and plans: name, category, USD cost, margin %, minimum profit (BIF), active flag, and checklist fields (label, type, required, help text, sort order).
- Rate panel: current rate, source, history table, manual override toggle + value.
- Pricing settings (global): fee %, rate buffer %, rounding step (500 or 1000), price lock minutes, max allowed rate change %.
- Finance view: per order expected cost vs actual cost (admin enters actual USD paid), profit per order and per month.

# 5. Order statuses
PENDING_PAYMENT → PAYMENT_SUBMITTED → PAID (admin verified) → ACTIVATING → ACTIVATED
Also: FAILED, REFUNDED, EXPIRED (price lock passed without payment). Log every status change (who, when, from, to).

# 6. Exchange rate (automatic, parallel market)
- Source: Binance P2P USDT/BIF BUY ads (Lumicash payment method). The endpoint is public but undocumented — isolate it in one adapter module (`lib/rates/binanceP2P.ts`) so it can be swapped.
- Cron every 3 hours: fetch ads, take the MEDIAN of the top 5–10 prices, store raw rate.
- Sanity check: if change vs last good rate > max allowed % (default 10%), do NOT apply; keep old rate and alert admin on Telegram.
- On fetch failure: keep last good rate, alert admin. Prices must never be blank.
- Manual override in admin wins while enabled.
- Store every rate: `exchange_rates (id, source, raw_rate, applied_rate, is_override, status, created_at)`.

# 7. Pricing formula (server-side only, in `lib/pricing.ts`, fully unit-tested)
```
fees_usd    = cost_usd × fee_pct
rate        = applied_rate × (1 + buffer_pct)
cost_bif    = (cost_usd + fees_usd) × rate
profit_bif  = max(cost_bif × margin_pct, min_profit_bif)
final_bif   = roundUp(cost_bif + profit_bif, rounding_step)
```
- margin_pct and min_profit_bif are per plan (fallback to global defaults).
- When an order is created, store: final price, rate used, expected cost, and price_valid_until (now + lock minutes). Later rate changes never affect existing orders.
- The public API returns ONLY final BIF prices — never cost, rate or margin.

# 8. Data model (Prisma) — design it, starting from:
`Service`, `Plan`, `ChecklistField`, `Customer` (phone unique, name, email), `Order` (code, planId, customerId, status, priceBif, rateUsed, expectedCostBif, actualCostUsd, priceValidUntil, activatedAt, expiresAt, internalNotes), `OrderAnswer` (orderId, fieldId, value), `Payment` (orderId, method, reference, proofKey, verifiedById, verifiedAt), `ExchangeRate`, `Settings`, `StatusLog`, `AdminUser`.

# 9. API routes
- GET  /api/services — active services, plans, final BIF prices, checklists
- POST /api/orders — create order (validates checklist answers, locks price)
- GET  /api/orders/[code]?phone= — status lookup
- POST /api/orders/[code]/payment — reference + screenshot upload
- GET  /api/cron/rates — rate job (protected by CRON_SECRET)
- Admin routes under /api/admin/* (session + role required)

# 10. Security
- Zod validation on every input; rate limiting on public POST routes; CAPTCHA (Cloudflare Turnstile) on the order form.
- Uploads: images only, max 5 MB, private bucket, random keys.
- Status lookup requires code AND phone (no enumeration).
- Never store card data or customer passwords. Admin 2FA required.
- Security headers, CSRF-safe patterns, no secrets in client bundles.

# 11. Phase 2 (design for it, don't build yet)
Renewal reminders (WhatsApp 3 days before expiry), customer history, quote requests for "Other", phone-OTP customer accounts, French + Kirundi i18n (structure text for i18n from day one), automatic payment confirmation if a wallet API becomes available.

# 12. How to work
1. First, give me a short plan: folder structure, Prisma schema, and the list of steps. Wait for my OK.
2. Then build in small steps, one feature at a time, in this order: project setup + Chakra theme → Prisma schema + seed (services: ChatGPT Plus, ChatGPT Go, Claude Pro, Netflix, Spotify, Other) → pricing lib + tests → rate job → public services page → order flow → status page → admin auth → admin orders → admin services/settings/rates → notifications.
3. After each step: tell me what you changed, how to run/test it, and what's next.
4. Use clean, typed, commented code. Ask me when a business decision is unclear (prices, checklist wording, numbers) instead of guessing. Use placeholders like [YOUR LUMICASH NUMBER] for real business details.
