#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { planFfmpegArgs } from './routes/process.js';
import { runFfmpeg } from './services/ffmpeg/run.js';
import { writeSidecar, type Sidecar } from './services/library/sidecar.js';

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? './data/uploads';
const OUTPUT_DIR = process.env.OUTPUT_DIR ?? './data/outputs';

async function main(): Promise<void> {
  const [, , cmd, specPath, ...rest] = process.argv;

  if (!cmd || (cmd !== 'plan' && cmd !== 'render')) {
    printHelp();
    process.exit(cmd ? 2 : 0);
  }
  if (!specPath) {
    console.error('error: missing <spec.json>');
    printHelp();
    process.exit(2);
  }
  if (!fs.existsSync(specPath)) {
    console.error(`error: spec file not found: ${specPath}`);
    process.exit(2);
  }
  const raw = fs.readFileSync(specPath, 'utf8');
  let spec: unknown;
  try {
    spec = JSON.parse(raw);
  } catch (err) {
    console.error(`error: spec is not valid JSON: ${(err as Error).message}`);
    process.exit(2);
  }

  const explicitOutIdx = rest.indexOf('--output');
  const explicitOut =
    explicitOutIdx >= 0 && rest[explicitOutIdx + 1] ? rest[explicitOutIdx + 1] : undefined;

  if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const plan = await planFfmpegArgs(spec, UPLOAD_DIR, OUTPUT_DIR);
  const finalOut = explicitOut ?? plan.outPath;
  if (explicitOut) {
    plan.args[plan.args.length - 1] = explicitOut;
  }

  if (cmd === 'plan') {
    console.log(JSON.stringify({ args: plan.args, outPath: finalOut }, null, 2));
    return;
  }

  console.log(`[cli] running ffmpeg → ${finalOut}`);
  const t0 = Date.now();
  await runFfmpeg(plan.args, { onStderr: (c) => process.stderr.write(c) });
  const renderMs = Date.now() - t0;

  const size = fs.existsSync(finalOut) ? fs.statSync(finalOut).size : 0;
  const sidecar: Sidecar = {
    file: path.basename(finalOut),
    size,
    createdAt: Date.now(),
    renderMs,
    title: plan.spec.title,
    tag: plan.spec.tag,
    spec: plan.spec,
    ffmpegArgs: plan.args,
  };
  writeSidecar(finalOut, sidecar);
  console.log(`[cli] done in ${renderMs}ms — wrote ${size} bytes`);
}

function printHelp(): void {
  console.log(`ffes — ffmpeg-edit-server CLI

Commands:
  ffes plan <spec.json>                       Print the ffmpeg argv plan.
  ffes render <spec.json> [--output <path>]   Render the spec to MP4.

Env:
  UPLOAD_DIR   (default ./data/uploads)
  OUTPUT_DIR   (default ./data/outputs)
  FFMPEG_BIN / FFPROBE_BIN
`);
}

main().catch((err) => {
  console.error('[cli] failed:', err.message ?? err);
  if (err && (err as { stderr?: string }).stderr) {
    console.error('--- ffmpeg stderr ---\n' + (err as { stderr: string }).stderr.slice(-2000));
  }
  process.exit(1);
});
