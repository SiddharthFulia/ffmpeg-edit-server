import { Router, type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { validateSpec } from '../utils/validateSpec.js';
import { expandSegments } from '../utils/expandSegments.js';
import { safeJoin } from '../utils/safePath.js';
import { ffprobeDuration, runFfmpeg } from '../services/ffmpeg/run.js';
import { buildConcatGraph } from '../services/ffmpeg/concat.js';
import { cropExprForAspect, cropExprForCustom } from '../services/ffmpeg/cropFilter.js';
import { fpsFilter } from '../services/ffmpeg/fps.js';
import { resolveEncoder, x264Args } from '../services/ffmpeg/x264.js';
import { buildAmix } from '../services/ffmpeg/amix.js';
import { writeSidecar, type Sidecar } from '../services/library/sidecar.js';

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? './data/uploads';
const OUTPUT_DIR = process.env.OUTPUT_DIR ?? './data/outputs';

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

ensureDir(UPLOAD_DIR);
ensureDir(OUTPUT_DIR);

export const processRouter = Router();

processRouter.post('/process', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const spec = validateSpec(req.body);

    const uniqueFiles = Array.from(new Set(spec.segments.map((s) => s.file)));
    const clipDurations: Record<string, number> = {};
    for (const f of uniqueFiles) {
      const abs = safeJoin(UPLOAD_DIR, f);
      if (!fs.existsSync(abs)) {
        const err: NodeJS.ErrnoException = new Error(`upload not found: ${f}`);
        err.code = 'ENOENT';
        throw err;
      }
      // only probe when needed — ffprobe per clip adds up fast
      if (spec.segments.some((s) => s.file === f && s.mode === 'remove')) {
        clipDurations[f] = await ffprobeDuration(abs);
      }
    }

    if (spec.music) {
      const abs = safeJoin(UPLOAD_DIR, spec.music.file);
      if (!fs.existsSync(abs)) {
        const err: NodeJS.ErrnoException = new Error(`music not found: ${spec.music.file}`);
        err.code = 'ENOENT';
        throw err;
      }
    }

    const windows = expandSegments(spec.segments, clipDurations);

    const encoder = resolveEncoder(spec.encoder);
    const filterParts: string[] = [];
    if (spec.crop) {
      filterParts.push(cropExprForCustom(spec.crop));
    } else if (spec.aspect) {
      const a = cropExprForAspect(spec.aspect);
      if (a) filterParts.push(a);
    }
    const fpsExpr = fpsFilter(encoder.fps);
    if (fpsExpr) filterParts.push(fpsExpr);
    // belt-and-braces: x264 requires yuv420p
    filterParts.push('format=yuv420p');
    const videoFilter = filterParts.join(',');

    const graph = buildConcatGraph(windows, UPLOAD_DIR, { videoFilter });

    const extraInputArgs: string[] = [];
    const extraFilterParts: string[] = [];
    let audioOutLabel = graph.audioMap;

    if (spec.music) {
      const musicPath = safeJoin(UPLOAD_DIR, spec.music.file);
      const musicInputIndex = windows.length;
      const amix = buildAmix(spec.music, musicInputIndex, graph.audioMap, musicPath);
      extraInputArgs.push(...amix.inputArgs);
      extraFilterParts.push(amix.filterFragment);
      audioOutLabel = amix.audioMap;
    }

    const filterComplex = [graph.filterComplex, ...extraFilterParts].join(';');

    const outName = `out-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}.mp4`;
    const outPath = safeJoin(OUTPUT_DIR, outName);

    const args: string[] = [
      '-y',
      '-hide_banner',
      ...graph.inputArgs,
      ...extraInputArgs,
      '-filter_complex',
      filterComplex,
      '-map',
      graph.videoMap,
      '-map',
      audioOutLabel,
      ...x264Args(encoder),
      outPath,
    ];

    const t0 = Date.now();
    const result = await runFfmpeg(args);
    const renderMs = Date.now() - t0;

    if (!fs.existsSync(outPath)) {
      const err = new Error('ffmpeg succeeded but output file is missing') as NodeJS.ErrnoException;
      err.code = 'ENOENT';
      throw err;
    }
    const size = fs.statSync(outPath).size;

    const sidecar: Sidecar = {
      file: outName,
      size,
      createdAt: Date.now(),
      renderMs,
      title: spec.title,
      tag: spec.tag,
      spec,
      ffmpegArgs: args,
    };
    writeSidecar(outPath, sidecar);

    res.json({
      ok: true,
      file: outName,
      size,
      renderMs,
      ffmpegMs: result.durationMs,
      sidecar,
      playbackUrl: `/library/file/${encodeURIComponent(outName)}`,
      posterUrl: `/library/poster/${encodeURIComponent(outName)}`,
    });
  } catch (err) {
    next(err);
  }
});

export async function planFfmpegArgs(spec: unknown, uploadDir: string, outputDir: string) {
  const parsed = validateSpec(spec);
  const uniqueFiles = Array.from(new Set(parsed.segments.map((s) => s.file)));
  const clipDurations: Record<string, number> = {};
  for (const f of uniqueFiles) {
    const abs = safeJoin(uploadDir, f);
    if (!fs.existsSync(abs)) continue;
    if (parsed.segments.some((s) => s.file === f && s.mode === 'remove')) {
      clipDurations[f] = await ffprobeDuration(abs);
    }
  }
  const windows = expandSegments(parsed.segments, clipDurations);
  const encoder = resolveEncoder(parsed.encoder);
  const filterParts: string[] = [];
  if (parsed.crop) filterParts.push(cropExprForCustom(parsed.crop));
  else if (parsed.aspect) {
    const a = cropExprForAspect(parsed.aspect);
    if (a) filterParts.push(a);
  }
  const fpsExpr = fpsFilter(encoder.fps);
  if (fpsExpr) filterParts.push(fpsExpr);
  filterParts.push('format=yuv420p');
  const videoFilter = filterParts.join(',');

  const graph = buildConcatGraph(windows, uploadDir, { videoFilter });
  const extraInputArgs: string[] = [];
  const extraFilterParts: string[] = [];
  let audioOutLabel = graph.audioMap;
  if (parsed.music) {
    const musicPath = safeJoin(uploadDir, parsed.music.file);
    const amix = buildAmix(parsed.music, windows.length, graph.audioMap, musicPath);
    extraInputArgs.push(...amix.inputArgs);
    extraFilterParts.push(amix.filterFragment);
    audioOutLabel = amix.audioMap;
  }
  const filterComplex = [graph.filterComplex, ...extraFilterParts].join(';');
  const outPath = path.join(outputDir, `out-${Date.now().toString(36)}.mp4`);
  const args = [
    '-y',
    '-hide_banner',
    ...graph.inputArgs,
    ...extraInputArgs,
    '-filter_complex',
    filterComplex,
    '-map',
    graph.videoMap,
    '-map',
    audioOutLabel,
    ...x264Args(encoder),
    outPath,
  ];
  return { args, outPath, spec: parsed };
}
