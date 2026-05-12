export function fpsFilter(targetFps: number | undefined): string | null {
  if (!targetFps || targetFps <= 0) return null;
  if (!Number.isFinite(targetFps)) return null;
  return `fps=${targetFps}`;
}
