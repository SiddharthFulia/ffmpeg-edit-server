import fs from 'node:fs';
import path from 'node:path';
import { readSidecar, deleteSidecar, type Sidecar } from './sidecar.js';
import { safeJoin } from '../../utils/safePath.js';

export interface LibraryItem {
  file: string;
  size: number;
  createdAt: number;
  title?: string;
  tag?: string;
  hasSidecar: boolean;
}

export function listLibrary(outputDir: string): LibraryItem[] {
  if (!fs.existsSync(outputDir)) return [];
  const items: LibraryItem[] = [];
  const entries = fs.readdirSync(outputDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!entry.name.toLowerCase().endsWith('.mp4')) continue;

    const full = path.join(outputDir, entry.name);
    const stat = fs.statSync(full);
    const sidecar = readSidecar(full);

    items.push({
      file: entry.name,
      size: stat.size,
      createdAt: sidecar?.createdAt ?? stat.mtimeMs,
      title: sidecar?.title,
      tag: sidecar?.tag,
      hasSidecar: !!sidecar,
    });
  }
  items.sort((a, b) => b.createdAt - a.createdAt);
  return items;
}

export interface ItemDetail {
  item: LibraryItem;
  sidecar: Sidecar | null;
  absPath: string;
}

export function getItem(outputDir: string, file: string): ItemDetail | null {
  const abs = safeJoin(outputDir, file);
  if (!fs.existsSync(abs)) return null;
  const stat = fs.statSync(abs);
  if (!stat.isFile()) return null;
  const sidecar = readSidecar(abs);
  return {
    item: {
      file,
      size: stat.size,
      createdAt: sidecar?.createdAt ?? stat.mtimeMs,
      title: sidecar?.title,
      tag: sidecar?.tag,
      hasSidecar: !!sidecar,
    },
    sidecar,
    absPath: abs,
  };
}

export interface DeleteResult {
  file: string;
  ok: boolean;
  reason?: string;
}

export function deleteItem(outputDir: string, file: string, hasAuth: boolean): DeleteResult {
  let abs: string;
  try {
    abs = safeJoin(outputDir, file);
  } catch {
    return { file, ok: false, reason: 'bad path' };
  }
  if (!fs.existsSync(abs)) return { file, ok: false, reason: 'not found' };

  const sidecar = readSidecar(abs);
  if (sidecar?.tag === 'vault' && !hasAuth) {
    return { file, ok: false, reason: 'vault items require auth' };
  }

  fs.unlinkSync(abs);
  deleteSidecar(abs);
  return { file, ok: true };
}

export function bulkDelete(
  outputDir: string,
  files: string[],
  hasAuth: boolean,
): DeleteResult[] {
  if (!Array.isArray(files)) return [];
  return files.map((f) => deleteItem(outputDir, f, hasAuth));
}
