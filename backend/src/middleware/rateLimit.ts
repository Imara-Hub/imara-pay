/**
 * Small per-IP rate limiter for public POST routes (fixed window, in memory).
 * On serverless each instance counts separately: it stops bursts and scripts,
 * CAPTCHA (Turnstile) comes later on the order form.
 */
import type { RequestHandler } from 'express';

export function rateLimit({ max, windowMs, now = () => Date.now() }: { max: number; windowMs: number; now?: () => number }): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req, res, next) => {
    const t = now();
    const key = req.ip ?? 'unknown';
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + windowMs };
      hits.set(key, entry);
      // keep memory bounded
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
    }
    entry.count++;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - t) / 1000)));
      res.status(429).json({ error: 'TOO_MANY_REQUESTS' });
      return;
    }
    next();
  };
}
