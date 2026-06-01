import type { AspectPreset, CustomCrop } from '../../types/EditSpec.js';

export function cropExprForAspect(aspect: AspectPreset): string | null {
  if (aspect === 'original') return null;

  const [num, den] = aspect.split(':').map(Number);
  if (!num || !den) {
    throw new Error(`cropExprForAspect: unknown aspect "${aspect}"`);
  }

  // floor(.../2)*2 keeps output dims even — yuv420p requirement.
  // Commas inside min(...) MUST be escaped as `\,` so ffmpeg does not
  // interpret them as filter-chain separators inside -filter_complex.
  const w = `floor(min(iw\\,ih*${num}/${den})/2)*2`;
  const h = `floor(min(ih\\,iw*${den}/${num})/2)*2`;
  const x = `(iw-${w})/2`;
  const y = `(ih-${h})/2`;
  return `crop=${w}:${h}:${x}:${y}`;
}

export function cropExprForCustom(custom: CustomCrop): string {
  if (!custom || custom.w <= 0 || custom.h <= 0) {
    throw new Error('cropExprForCustom: w/h must be positive');
  }
  const w = `floor(${num(custom.w)}/2)*2`;
  const h = `floor(${num(custom.h)}/2)*2`;
  // Escape commas in min/max for -filter_complex parsing.
  const x = `min(max(${num(custom.x ?? 0)}\\,0)\\,iw-${w})`;
  const y = `min(max(${num(custom.y ?? 0)}\\,0)\\,ih-${h})`;
  return `crop=${w}:${h}:${x}:${y}`;
}

function num(n: number): string {
  return String(Math.max(0, Math.floor(n)));
}
