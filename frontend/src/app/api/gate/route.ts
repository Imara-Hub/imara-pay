/**
 * POST /api/gate { key } → gives this device access to the admin (sets the gate cookie).
 * A wrong key gets the same 404 as any unknown address.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { GATE_COOKIE, gateCookieOptions, gateCookieValue, keyMatches } from '@/lib/adminGate';

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const body = (await req.json().catch(() => null)) as { key?: unknown } | null;
  const value = gateCookieValue();
  if (!value || !keyMatches(body?.key)) {
    await new Promise((r) => setTimeout(r, 600)); // slows guessing; the key is long anyway
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }
  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(GATE_COOKIE, value, gateCookieOptions);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
