import { Router, type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { listLibrary, getItem, deleteItem, bulkDelete } from '../services/library/store.js';
import { streamFileWithRange } from '../services/library/rangeStream.js';
import { extractPoster } from '../services/ffmpeg/poster.js';
import { safeJoin } from '../utils/safePath.js';

const OUTPUT_DIR = process.env.OUTPUT_DIR ?? './data/outputs';
const POSTER_DIR = process.env.POSTER_DIR ?? './data/posters';

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

ensureDir(OUTPUT_DIR);
ensureDir(POSTER_DIR);

type FileParams = { file: string };

export const libraryRouter = Router();

libraryRouter.get('/library', (_req: Request, res: Response) => {
  res.json({ items: listLibrary(OUTPUT_DIR) });
});

libraryRouter.get(
  '/library/info/:file',
  (req: Request<FileParams>, res: Response, next: NextFunction) => {
    try {
      const detail = getItem(OUTPUT_DIR, req.params.file);
      if (!detail) {
        res.status(404).json({ error: 'not found' });
        return;
      }
      res.json(detail);
    } catch (err) {
      next(err);
    }
  },
);

libraryRouter.get(
  '/library/file/:file',
  (req: Request<FileParams>, res: Response, next: NextFunction) => {
    try {
      const abs = safeJoin(OUTPUT_DIR, req.params.file);
      if (!fs.existsSync(abs)) {
        res.status(404).json({ error: 'not found' });
        return;
      }
      streamFileWithRange(abs, req, res);
    } catch (err) {
      next(err);
    }
  },
);

libraryRouter.get(
  '/library/poster/:file',
  async (req: Request<FileParams>, res: Response, next: NextFunction) => {
    try {
      const abs = safeJoin(OUTPUT_DIR, req.params.file);
      if (!fs.existsSync(abs)) {
        res.status(404).json({ error: 'not found' });
        return;
      }
      const poster = await extractPoster(abs, POSTER_DIR);
      streamFileWithRange(poster, req, res);
    } catch (err) {
      next(err);
    }
  },
);

libraryRouter.delete('/library/:file', (req: Request<FileParams>, res: Response) => {
  const hasAuth = !!req.hasAuth;
  const result = deleteItem(OUTPUT_DIR, req.params.file, hasAuth);
  if (!result.ok) {
    const status = result.reason === 'not found' ? 404 : 403;
    res.status(status).json(result);
    return;
  }
  res.json(result);
});

libraryRouter.post('/library/bulk-delete', (req: Request, res: Response) => {
  const files = (req.body?.files as string[] | undefined) ?? [];
  if (!Array.isArray(files) || files.length === 0) {
    res.status(400).json({ error: 'body.files must be a non-empty array of filenames' });
    return;
  }
  const hasAuth = !!req.hasAuth;
  const results = bulkDelete(OUTPUT_DIR, files, hasAuth);
  res.json({ results });
});

libraryRouter.get('/library/stats', (_req: Request, res: Response) => {
  const items = listLibrary(OUTPUT_DIR);
  const totalBytes = items.reduce((acc, x) => acc + x.size, 0);
  res.json({
    count: items.length,
    totalBytes,
    totalMegabytes: Math.round((totalBytes / 1024 / 1024) * 100) / 100,
    outputDir: path.resolve(OUTPUT_DIR),
  });
});
