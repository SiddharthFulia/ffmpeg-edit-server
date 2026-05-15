import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ffes-test-'));
const UPLOAD_DIR = path.join(TMP, 'uploads');
const OUTPUT_DIR = path.join(TMP, 'outputs');
const POSTER_DIR = path.join(TMP, 'posters');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
fs.mkdirSync(POSTER_DIR, { recursive: true });

process.env.UPLOAD_DIR = UPLOAD_DIR;
process.env.OUTPUT_DIR = OUTPUT_DIR;
process.env.POSTER_DIR = POSTER_DIR;
process.env.NODE_ENV = 'test';

function ffmpegAvailable(): boolean {
  try {
    const r = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return r.status === 0;
  } catch {
    return false;
  }
}
const HAS_FFMPEG = ffmpegAvailable();

// load app AFTER env is set so the routers pick up our temp dirs
let app: import('express').Express;
beforeAll(async () => {
  const mod = await import('../src/server.js');
  app = mod.buildApp();
});

afterAll(() => {
  try {
    fs.rmSync(TMP, { recursive: true, force: true });
  } catch {
    // ignore
  }
});

beforeEach(() => {
  for (const f of fs.readdirSync(OUTPUT_DIR)) {
    fs.unlinkSync(path.join(OUTPUT_DIR, f));
  }
});

describe('health', () => {
  it('GET /health returns ok=true', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.service).toBe('ffmpeg-edit-server');
  });
});

describe('upload', () => {
  it('rejects upload with no files', async () => {
    const res = await request(app).post('/upload');
    expect(res.status).toBe(400);
  });

  it('accepts a small file as "files"', async () => {
    const fake = path.join(TMP, 'fake.mp4');
    fs.writeFileSync(fake, Buffer.alloc(64, 0));
    const res = await request(app).post('/upload').attach('files', fake);
    expect(res.status).toBe(200);
    expect(res.body.uploads).toHaveLength(1);
    expect(res.body.uploads[0].file).toMatch(/\.mp4$/);
  });
});

describe('process — validation', () => {
  it('rejects spec without segments', async () => {
    const res = await request(app).post('/process').send({});
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('EBADSPEC');
  });

  it('rejects unknown aspect', async () => {
    const res = await request(app)
      .post('/process')
      .send({
        segments: [{ file: 'a.mp4', mode: 'keep', start: 0, end: 1 }],
        aspect: 'banana',
      });
    expect(res.status).toBe(400);
  });

  it('rejects missing upload file', async () => {
    const res = await request(app)
      .post('/process')
      .send({
        segments: [{ file: 'does-not-exist.mp4', mode: 'keep', start: 0, end: 1 }],
      });
    expect(res.status).toBe(404);
  });
});

describe('library', () => {
  it('GET /library is empty initially', async () => {
    const res = await request(app).get('/library');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
  });

  it('GET /library/stats returns zero count when empty', async () => {
    const res = await request(app).get('/library/stats');
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(0);
    expect(res.body.totalBytes).toBe(0);
  });

  it('DELETE on missing file returns 404', async () => {
    const res = await request(app).delete('/library/nope.mp4');
    expect(res.status).toBe(404);
  });

  it('bulk-delete rejects empty array', async () => {
    const res = await request(app).post('/library/bulk-delete').send({ files: [] });
    expect(res.status).toBe(400);
  });
});

describe('render (real ffmpeg)', () => {
  it.skipIf(!HAS_FFMPEG)('renders a tiny 1s testsrc clip end-to-end', async () => {
    const fake = path.join(UPLOAD_DIR, 'testsrc.mp4');
    const r = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'testsrc=size=320x240:rate=15:duration=1',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=1',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-shortest',
        fake,
      ],
      { stdio: 'ignore' },
    );
    expect(r.status).toBe(0);
    expect(fs.existsSync(fake)).toBe(true);

    const res = await request(app)
      .post('/process')
      .send({
        segments: [{ file: 'testsrc.mp4', mode: 'keep', start: 0, end: 0.5 }],
        aspect: '1:1',
        title: 'integration-test',
        encoder: { preset: 'ultrafast', crf: 30, fps: 15, audioBitrateKbps: 64 },
      });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.file).toMatch(/\.mp4$/);
    expect(res.body.size).toBeGreaterThan(0);

    const outPath = path.join(OUTPUT_DIR, res.body.file);
    const sidecarPath = outPath.replace(/\.mp4$/, '.json');
    expect(fs.existsSync(outPath)).toBe(true);
    expect(fs.existsSync(sidecarPath)).toBe(true);

    const list = await request(app).get('/library');
    expect(list.status).toBe(200);
    expect(list.body.items.length).toBe(1);
    expect(list.body.items[0].title).toBe('integration-test');

    const ranged = await request(app)
      .get(`/library/file/${encodeURIComponent(res.body.file)}`)
      .set('Range', 'bytes=0-99');
    expect(ranged.status).toBe(206);
    expect(ranged.headers['content-range']).toMatch(/^bytes 0-99\/\d+$/);

    const del = await request(app).delete(`/library/${encodeURIComponent(res.body.file)}`);
    expect(del.status).toBe(200);
    expect(del.body.ok).toBe(true);
    expect(fs.existsSync(outPath)).toBe(false);
  }, 60000);
});
