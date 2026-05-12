import fs from 'node:fs';
import path from 'node:path';
import type { EditSpec } from '../../types/EditSpec.js';

export interface Sidecar {
  file: string;
  size: number;
  createdAt: number;
  renderMs: number;
  title?: string;
  tag?: string;
  spec: EditSpec;
  ffmpegArgs: string[];
}

export function sidecarPathFor(mp4Path: string): string {
  const dir = path.dirname(mp4Path);
  const base = path.basename(mp4Path, path.extname(mp4Path));
  return path.join(dir, `${base}.json`);
}

export function writeSidecar(mp4Path: string, data: Sidecar): void {
  const target = sidecarPathFor(mp4Path);
  fs.writeFileSync(target, JSON.stringify(data, null, 2), 'utf8');
}

export function readSidecar(mp4Path: string): Sidecar | null {
  const target = sidecarPathFor(mp4Path);
  if (!fs.existsSync(target)) return null;
  try {
    const raw = fs.readFileSync(target, 'utf8');
    return JSON.parse(raw) as Sidecar;
  } catch {
    return null;
  }
}

export function deleteSidecar(mp4Path: string): boolean {
  const target = sidecarPathFor(mp4Path);
  if (!fs.existsSync(target)) return false;
  fs.unlinkSync(target);
  return true;
}
