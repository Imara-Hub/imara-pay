/**
 * Admin API client. Calls go through this website (/api/admin/* is forwarded to the API),
 * so the httpOnly login cookie is sent automatically and never readable by scripts.
 */
export class AdminApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    /** validation details: the first problem's code (e.g. PASSWORD_TOO_SHORT) */
    public detail?: string,
  ) {
    super(code);
  }
}

export async function adminApi<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/admin${path}`, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: init.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new AdminApiError(0, 'NETWORK');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const body = data as { error?: string; issues?: { code?: string }[] };
    throw new AdminApiError(res.status, body.error ?? `HTTP_${res.status}`, body.issues?.[0]?.code);
  }
  return data as T;
}

/** Messages for the error codes the admin API returns. */
export function errorText(err: unknown): string {
  const code = err instanceof AdminApiError ? (err.code === 'VALIDATION' && err.detail && /^[A-Z_]+$/.test(err.detail) ? err.detail : err.code) : 'UNKNOWN';
  const map: Record<string, string> = {
    NETWORK: 'Cannot reach the server. Check your connection.',
    INVALID_CREDENTIALS: 'Wrong email or password.',
    CODE_WRONG: 'Wrong code. Check the 6 digits in your authenticator app.',
    CODE_INVALID: 'Enter the 6-digit code.',
    TOO_MANY_ATTEMPTS: 'Too many wrong codes. Log in again.',
    TOO_MANY_REQUESTS: 'Too many tries. Wait 15 minutes and try again.',
    UNAUTHORIZED: 'Your session has ended. Log in again.',
    BAD_ORIGIN: 'Request refused (wrong website address).',
    PRICE_LOCKED: 'This order has a locked price; it cannot be changed.',
    VALIDATION: 'Some values are not valid. Check the form.',
    OWNER_ONLY: 'Only an owner can do this.',
    INVITE_INVALID: 'This invite link is not valid any more (used, cancelled or older than 7 days). Ask for a new one.',
    ALREADY_ADMIN: 'This email already has an admin account.',
    PASSWORD_TOO_SHORT: 'The password needs at least 12 characters.',
    NOT_YOURSELF: 'You cannot do this to your own account.',
    EMAIL_INVALID: 'Enter a valid email address.',
    RATE_RANGE: 'Enter a rate between 1,000 and 100,000 BIF per USD.',
    SETUP_CLOSED: 'The owner account already exists. Log in, or ask the owner for an invite link.',
    QR_INVALID: 'This QR code is not a valid Imara Pay login code.',
    QR_EXPIRED: 'This QR code has expired or was already used. Make a new one on the computer.',
    QR_NUMBER_WRONG: 'That was not the number on the computer, so the login was cancelled. Make a new QR code and try again.',
  };
  return map[code] ?? `Something went wrong (${code}).`;
}

export type AdminRole = 'OWNER' | 'STAFF';
export type Me = { email: string; role: AdminRole };

/* ── Shared types (match backend/src/routes/admin/*) ─────────────────────── */

export const ORDER_STATUSES = [
  'QUOTE_REQUESTED',
  'PENDING_PAYMENT',
  'PAYMENT_SUBMITTED',
  'PAID',
  'ACTIVATING',
  'ACTIVATED',
  'FAILED',
  'REFUNDED',
  'EXPIRED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type OrderRow = {
  code: string;
  status: OrderStatus;
  service: string;
  brand: string | null;
  plan: string | null;
  period: string | null;
  quantity: number;
  paymentMethod: string;
  priceBif: number | null;
  shownPriceBif: number | null;
  hasActualCost: boolean;
  createdAt: string;
  updatedAt: string;
  expiresAt: string | null;
};

export type Overview = {
  newToday: number;
  waitingPayment: number;
  toActivate: number;
  quotes: number;
  endingSoon: number;
  /** owners only */
  month: { salesBif: number; profitBif: number; orders: number } | null;
};

/** Money fields are missing for staff. */
export type OrderDetail = {
  code: string;
  status: OrderStatus;
  service: { name: string; slug: string; brand: string | null };
  plan: { id: string; name: string; period: string; costUsd: number | null } | null;
  quantity: number;
  paymentMethod: string;
  locale: string;
  details: { key: string; label: string; value: string }[];
  priceBif: number | null;
  shownPriceBif: number | null;
  appliedRate?: number | null;
  rateUsed?: number | null;
  expectedCostBif?: number | null;
  priceValidUntil: string | null;
  actualCostUsd?: number | null;
  actualCostBif?: number | null;
  profitBif?: number | null;
  activatedAt: string | null;
  expiresAt: string | null;
  internalNotes: string | null;
  createdAt: string;
  history: { from: string | null; to: string; by: string; note: string | null; at: string }[];
};

export type Settings = {
  pricing: { feePct: number; rateBufferPct: number; roundingStep: number; defaultMarginPct: number; defaultMinProfitBif: number };
  priceLockMinutes: number;
  maxRateChangePct: number;
  rateOverrideBif: number | null;
  updatedAt: string;
};

/* ── Formatting ──────────────────────────────────────────────────────────── */

export const bif = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${Math.round(n).toLocaleString('en-US')} BIF`);
export const usd = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `$${n.toFixed(2)}`);
export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${+(n * 100).toFixed(2)}%`);
export const when = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

export const methodLabel = (m: string) => ({ LUMICASH: 'Lumicash', ECOCASH: 'Ecocash', BANK_TRANSFER: 'Bank transfer' })[m] ?? m;

export const STATUS_LABEL: Record<OrderStatus, string> = {
  QUOTE_REQUESTED: 'Quote requested',
  PENDING_PAYMENT: 'Waiting for payment',
  PAYMENT_SUBMITTED: 'Payment sent',
  PAID: 'Paid',
  ACTIVATING: 'Activating',
  ACTIVATED: 'Activated',
  EXPIRED: 'Expired',
  FAILED: 'Failed / cancelled',
  REFUNDED: 'Refunded',
};

export const STATUS_COLOR: Record<OrderStatus, string> = {
  QUOTE_REQUESTED: 'purple',
  PENDING_PAYMENT: 'yellow',
  PAYMENT_SUBMITTED: 'orange',
  PAID: 'blue',
  ACTIVATING: 'cyan',
  ACTIVATED: 'green',
  EXPIRED: 'gray',
  FAILED: 'red',
  REFUNDED: 'pink',
};
