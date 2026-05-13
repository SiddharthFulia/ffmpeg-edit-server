import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { sanitiseBasename } from '../utils/safePath.js';

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? './data/uploads';
const MAX_BYTES = Number(process.env.MAX_UPLOAD_BYTES ?? 524288000);
const TTL_SECONDS = Number(process.env.UPLOAD_TTL_SECONDS ?? 86400);

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

ensureDir(UPLOAD_DIR);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDir(UPLOAD_DIR);
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const safe = sanitiseBasename(file.originalname || 'clip');
    const ext = path.extname(safe).toLowerCase() || guessExt(file.mimetype);
    const base = path.basename(safe, path.extname(safe)).slice(0, 64) || 'clip';
    const stamp = Date.now().toString(36);
    const rnd = Math.random().toString(36).slice(2, 8);
    cb(null, `${stamp}-${rnd}-${base}${ext}`);
  },
});

function guessExt(mime: string | undefined): string {
  if (!mime) return '.bin';
  if (mime.startsWith('video/mp4')) return '.mp4';
  if (mime.includes('quicktime')) return '.mov';
  if (mime.startsWith('audio/mpeg')) return '.mp3';
  if (mime.startsWith('audio/wav')) return '.wav';
  if (mime.startsWith('audio/aac')) return '.aac';
  if (mime.startsWith('audio/ogg')) return '.ogg';
  if (mime.startsWith('audio/')) return '.audio';
  if (mime.startsWith('video/')) return '.video';
  return '.bin';
}

export const upload = multer({
  storage,
  limits: { fileSize: MAX_BYTES, files: 24 },
});

export const uploadRouter = Router();

uploadRouter.post(
  '/upload',
  upload.array('files', 24),
  (req: Request, res: Response) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      res.status(400).json({ error: 'no files uploaded (field name is "files")' });
      return;
    }
    res.json({
      ok: true,
      uploads: files.map((f) => ({
        file: f.filename,
        originalName: f.originalname,
        size: f.size,
        mimetype: f.mimetype,
      })),
    });
  },
);

export function sweepUploads(): { swept: string[]; kept: number } {
  const dir = UPLOAD_DIR;
  const swept: string[] = [];
  let kept = 0;
  if (!fs.existsSync(dir)) return { swept, kept };

  const now = Date.now();
  const ttlMs = TTL_SECONDS * 1000;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = path.join(dir, entry.name);
    try {
      const stat = fs.statSync(full);
      if (now - stat.mtimeMs > ttlMs) {
        fs.unlinkSync(full);
        swept.push(entry.name);
      } else {
        kept++;
      }
    } catch {
      // ignore
    }
  }
  return { swept, kept };
}

export function startUploadSweepLoop(intervalMs = 60 * 60 * 1000): NodeJS.Timeout {
  const t = setInterval(() => {
    try {
      const { swept } = sweepUploads();
      if (swept.length > 0) {
        // eslint-disable-next-line no-console
        console.log(`[upload-sweep] removed ${swept.length} expired files`);
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[upload-sweep] error', err);
    }
  }, intervalMs);
  t.unref?.();
  return t;
}

export const UPLOAD_DIR_RESOLVED = UPLOAD_DIR;
