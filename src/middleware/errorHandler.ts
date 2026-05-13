import type { NextFunction, Request, Response } from 'express';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction,
): void {
  const e = err as NodeJS.ErrnoException & { stderr?: string };
  let status = 500;
  switch (e?.code) {
    case 'EBADSPEC':
    case 'EBADPATH':
    case 'LIMIT_UNEXPECTED_FILE':
      status = 400;
      break;
    case 'LIMIT_FILE_SIZE':
      status = 413;
      break;
    case 'ETIMEDOUT':
      status = 504;
      break;
    case 'ENOENT':
      status = 404;
      break;
  }

  const payload: Record<string, unknown> = {
    error: e?.message ?? 'internal error',
  };
  if (e?.code) payload.code = e.code;
  // ffmpeg stderr is leaky — only return it outside production
  if (process.env.NODE_ENV !== 'production' && e?.stderr) {
    payload.stderr = String(e.stderr).slice(-2000);
  }

  // eslint-disable-next-line no-console
  console.error('[error]', status, e?.code ?? '?', e?.message);
  res.status(status).json(payload);
}
