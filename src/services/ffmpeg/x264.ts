import type { EncoderSpec } from '../../types/EditSpec.js';

export interface ResolvedEncoder {
  preset: string;
  crf: number;
  fps: number;
  audioBitrateKbps: number;
}

export function resolveEncoder(spec?: EncoderSpec): ResolvedEncoder {
  const preset = spec?.preset ?? process.env.X264_PRESET ?? 'veryfast';
  const crf = spec?.crf ?? Number(process.env.X264_CRF ?? 20);
  const fps = spec?.fps ?? Number(process.env.DEFAULT_FPS ?? 30);
  const audioBitrateKbps = spec?.audioBitrateKbps ?? 160;
  return {
    preset,
    crf,
    fps: Number.isFinite(fps) ? fps : 30,
    audioBitrateKbps,
  };
}

export function x264Args(enc: ResolvedEncoder): string[] {
  // +faststart moves moov atom to front — required for HTTP range playback
  return [
    '-c:v',
    'libx264',
    '-preset',
    enc.preset,
    '-crf',
    String(enc.crf),
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    `${enc.audioBitrateKbps}k`,
    '-ar',
    '48000',
    '-movflags',
    '+faststart',
  ];
}
