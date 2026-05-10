export interface Window {
  file: string;
  ss: number;
  t: number;
}

export function isWindow(value: unknown): value is Window {
  if (!value || typeof value !== 'object') return false;
  const w = value as Record<string, unknown>;
  if (typeof w.file !== 'string' || w.file.length === 0) return false;
  if (typeof w.ss !== 'number' || !Number.isFinite(w.ss) || w.ss < 0) return false;
  if (typeof w.t !== 'number' || !Number.isFinite(w.t) || w.t <= 0) return false;
  return true;
}
