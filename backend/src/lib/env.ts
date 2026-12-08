/**
 * Environment variables, validated once at boot with Zod.
 * The app refuses to start with a clear message if something is missing,
 * instead of failing later in the middle of a request.
 *
 * Add new variables here as features are built (see .env.example).
 */
import { z } from 'zod';

/**
 * Required in production; locally (dev / test) falls back to `devValue` so the
 * project runs out of the box. In production a missing value stops the app at boot.
 */
function required<S extends z.ZodType>(schema: S, devValue: z.input<S>, isProduction: boolean) {
  // An empty value (e.g. `TOTP_ENCRYPTION_KEY=` in .env) counts as "not set".
  const blankIsUnset = (v: unknown) => (v === '' ? undefined : v);
  return z.preprocess(blankIsUnset, isProduction ? schema : schema.default(devValue as never));
}

/** Optional value where an empty string (e.g. `CRON_SECRET=` in .env) counts as "not set". */
const optional = <S extends z.ZodType>(schema: S) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

function buildSchema(isProduction: boolean) {
  return z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    // exact origin, no trailing slash; https in production (cookies are Secure there)
    FRONTEND_ORIGIN: required(
      isProduction
        ? z.url().refine((v) => /^https:\/\/[^/]+$/.test(v), { error: 'must be https://your-domain (no path, no trailing slash)' })
        : z.url(),
      'http://localhost:3000',
      isProduction,
    ),

    // PostgreSQL (Neon in production). Locally optional: without it the API runs on the
    // built-in catalog with in-memory orders/rates (nothing is saved).
    DATABASE_URL: isProduction ? z.string().regex(/^postgres(ql)?:\/\//, { error: 'must be a postgres:// URL' }) : optional(z.string()),

    // ── Exchange rate (BIF per 1 USD). Automatic from Binance P2P (see lib/rates). ──
    // Fallback until the first automatic rate, and the anchor for its sanity check.
    // (Override and max change % live in the Settings table, editable by the admin.)
    MANUAL_RATE_BIF: required(z.coerce.number().positive(), 6500, isProduction),
    RATE_REFRESH_HOURS: z.coerce.number().positive().default(3),
    // Protects GET /cron/rates (Vercel Cron sends it as "Authorization: Bearer …").
    // Required in production (the daily job also cleans old sessions); locally empty = route disabled.
    CRON_SECRET: isProduction ? z.string().min(16, { error: 'at least 16 random characters' }) : optional(z.string().min(16)),

    // Admin login: encrypts the 2-step (TOTP) secrets in the database. 32 random bytes, base64.
    // Generate: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
    TOTP_ENCRYPTION_KEY: required(
      z.string().refine((v) => Buffer.from(v, 'base64').length === 32, { error: 'must be 32 random bytes in base64' }),
      'ZGV2LW9ubHkta2V5LWRvLW5vdC11c2UtaW4tcHJvZCE=', // dev only
      isProduction,
    ),

    // Admin alerts (optional). Without them, alerts only go to the server log.
    TELEGRAM_BOT_TOKEN: optional(z.string()),
    TELEGRAM_ADMIN_CHAT_ID: optional(z.string()),

    /** WhatsApp that receives orders + payment screenshots: digits only with country code, e.g. 25779123456 */
    PAY_WHATSAPP_NUMBER: required(
      z.string().regex(/^\d{8,15}$/, { error: 'digits only, with country code (e.g. 25779123456)' }),
      '25700000000',
      isProduction,
    ),
  });
}

export type Env = z.infer<ReturnType<typeof buildSchema>>;

/** Validates a set of variables (exported for tests). Throws a readable error listing every problem. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = buildSchema(source.NODE_ENV === 'production').safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment variables:\n${problems}\nSee backend/.env.example`);
  }
  return parsed.data;
}

export const env = parseEnv(process.env);
export const isProd = env.NODE_ENV === 'production';
