import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';

export interface ParsedRange {
  start: number;
  end: number;
  total: number;
}

export function parseRange(headerValue: string | undefined, total: number): ParsedRange | null {
  if (!headerValue) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(headerValue.trim());
  if (!match) return null;
  const startStr = match[1];
  const endStr = match[2];

  let start: number;
  let end: number;

  if (startStr === '' && endStr === '') return null;
  if (startStr === '') {
    const suffix = parseInt(endStr, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else if (endStr === '') {
    start = parseInt(startStr, 10);
    end = total - 1;
  } else {
    start = parseInt(startStr, 10);
    end = parseInt(endStr, 10);
  }

  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (start < 0 || end < start) return null;
  if (start >= total) return null;
  if (end >= total) end = total - 1;

  return { start, end, total };
}

export function streamFileWithRange(filePath: string, req: Request, res: Response): void {
  const stat = fs.statSync(filePath);
  if (!stat.isFile()) {
    res.status(404).json({ error: 'not a file' });
    return;
  }
  const total = stat.size;
  const ext = path.extname(filePath).toLowerCase();
  const mime =
    ext === '.mp4'
      ? 'video/mp4'
      : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.png'
          ? 'image/png'
          : 'application/octet-stream';

  const range = parseRange(req.headers.range as string | undefined, total);

  if (!range) {
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', String(total));
    res.setHeader('Accept-Ranges', 'bytes');
    res.status(200);
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  const length = range.end - range.start + 1;
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Length', String(length));
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${total}`);
  res.status(206);
  fs.createReadStream(filePath, { start: range.start, end: range.end }).pipe(res);
}
