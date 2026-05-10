import path from 'node:path';

/** Resolve `name` under `baseDir`; throws EBADPATH on traversal or bad input. */
export function safeJoin(baseDir: string, name: string): string {
  if (typeof name !== 'string' || name.length === 0) {
    const err: NodeJS.ErrnoException = new Error('empty path');
    err.code = 'EBADPATH';
    throw err;
  }
  if (name.includes('\0')) {
    const err: NodeJS.ErrnoException = new Error('null byte in path');
    err.code = 'EBADPATH';
    throw err;
  }
  const absBase = path.resolve(baseDir);
  const absTarget = path.resolve(absBase, name);
  const baseWithSep = absBase.endsWith(path.sep) ? absBase : absBase + path.sep;
  if (absTarget !== absBase && !absTarget.startsWith(baseWithSep)) {
    const err: NodeJS.ErrnoException = new Error(`path traversal blocked: ${name}`);
    err.code = 'EBADPATH';
    throw err;
  }
  return absTarget;
}

export function sanitiseBasename(name: string): string {
  return name
    .replace(/[\\/]+/g, '_')
    .replace(/[ -]/g, '')
    .replace(/^\.+/, '')
    .slice(0, 200);
}
