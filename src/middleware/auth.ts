import type { NextFunction, Request, Response } from 'express';

declare module 'express-serve-static-core' {
  // eslint-disable-next-line @typescript-eslint/no-empty-interface
  interface Request {
    hasAuth?: boolean;
  }
}

/** Sets req.hasAuth; never rejects — routes decide whether to require it. */
export function attachAuthFlag(req: Request, _res: Response, next: NextFunction): void {
  const expected = process.env.AUTH_TOKEN ?? '';
  if (expected.length === 0) {
    req.hasAuth = true;
    return next();
  }
  const header = req.headers.authorization ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  req.hasAuth = !!match && match[1] === expected;
  return next();
}

/** Strict gate: 401 if hasAuth is false. */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const expected = process.env.AUTH_TOKEN ?? '';
  if (expected.length === 0) return next();
  if (req.hasAuth) return next();
  res.status(401).json({ error: 'authorization required', code: 'EAUTH' });
}
