import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { uploadRouter, startUploadSweepLoop, sweepUploads } from './routes/upload.js';
import { processRouter } from './routes/process.js';
import { libraryRouter } from './routes/library.js';
import { errorHandler } from './middleware/errorHandler.js';
import { attachAuthFlag } from './middleware/auth.js';

const PORT = Number(process.env.PORT ?? 4010);
const CORS_ORIGINS = (process.env.CORS_ORIGINS ?? '*').split(',').map((s) => s.trim());

export function buildApp(): express.Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      // CSP off so MP4 range streaming isn't blocked
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: CORS_ORIGINS.includes('*') ? true : CORS_ORIGINS,
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '4mb' }));
  app.use(attachAuthFlag);

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'ffmpeg-edit-server',
      uptime: process.uptime(),
      now: Date.now(),
    });
  });

  app.use('/', uploadRouter);
  app.use('/', processRouter);
  app.use('/', libraryRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'route not found' });
  });

  app.use(errorHandler);
  return app;
}

/* istanbul ignore next */
function main(): void {
  const app = buildApp();
  try {
    const { swept, kept } = sweepUploads();
    // eslint-disable-next-line no-console
    console.log(`[boot] upload sweep: removed ${swept.length}, kept ${kept}`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[boot] sweep failed', err);
  }
  startUploadSweepLoop();

  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`ffmpeg-edit-server listening on :${PORT}`);
  });
}

const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isMain) {
  main();
}
