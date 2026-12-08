/**
 * Central error handling.
 *
 * Errors sent to clients carry a language-neutral `error` code
 * (e.g. "VALIDATION", "NOT_FOUND"); the frontend translates it.
 * Internal details and stack traces are never sent to clients.
 */
import { randomUUID } from 'node:crypto';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

/** Throw this for expected failures (bad input, not found, forbidden...). */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'AppError';
  }
}

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND' });
};

/**
 * A short id per request (Vercel's own when present), sent back as X-Request-Id and shown
 * in error answers, so a problem a user reports can be found in the logs.
 */
export const requestId: RequestHandler = (req, res, next) => {
  const id = (req.get('x-vercel-id')?.split('::').pop() ?? randomUUID()).slice(0, 40);
  res.locals.requestId = id;
  res.set('X-Request-Id', id);
  next();
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.code });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'VALIDATION',
      issues: err.issues.map((i) => ({ path: i.path, code: i.message })),
    });
    return;
  }
  // body-parser errors (malformed JSON, body too large)
  const status = typeof err?.status === 'number' ? err.status : 500;
  if (status === 400 || status === 413) {
    res.status(status).json({ error: status === 413 ? 'PAYLOAD_TOO_LARGE' : 'BAD_REQUEST' });
    return;
  }

  const id = res.locals.requestId as string | undefined;
  // one line, easy to search in the Vercel logs; the request body is never logged (it can hold passwords)
  console.error(JSON.stringify({ level: 'error', requestId: id, method: req.method, path: req.path, message: String(err?.message ?? err) }));
  if (err?.stack) console.error(err.stack);
  res.status(500).json({ error: 'INTERNAL', requestId: id });
};
