import type {
  AspectPreset,
  CustomCrop,
  EditSpec,
  EncoderSpec,
  MusicSpec,
  Segment,
} from '../types/EditSpec.js';

export function validateSpec(input: unknown): EditSpec {
  if (!input || typeof input !== 'object') {
    bad('spec must be a JSON object');
  }
  const spec = input as Record<string, unknown>;

  if (!Array.isArray(spec.segments) || spec.segments.length === 0) {
    bad('spec.segments must be a non-empty array');
  }
  const segments: Segment[] = (spec.segments as unknown[]).map((s, i) =>
    parseSegment(s, i),
  );

  let aspect: AspectPreset | undefined;
  if (spec.aspect !== undefined) {
    aspect = parseAspect(spec.aspect);
  }
  let crop: CustomCrop | undefined;
  if (spec.crop !== undefined) {
    crop = parseCrop(spec.crop);
  }

  let music: MusicSpec | undefined;
  if (spec.music !== undefined) {
    music = parseMusic(spec.music);
  }

  let encoder: EncoderSpec | undefined;
  if (spec.encoder !== undefined) {
    encoder = parseEncoder(spec.encoder);
  }

  const title = parseOptString(spec.title, 'title');
  const tag = parseOptString(spec.tag, 'tag');

  return {
    segments,
    ...(aspect !== undefined ? { aspect } : {}),
    ...(crop !== undefined ? { crop } : {}),
    ...(music !== undefined ? { music } : {}),
    ...(encoder !== undefined ? { encoder } : {}),
    ...(title !== undefined ? { title } : {}),
    ...(tag !== undefined ? { tag } : {}),
  };
}

function parseSegment(value: unknown, i: number): Segment {
  if (!value || typeof value !== 'object') {
    bad(`segments[${i}] must be an object`);
  }
  const s = value as Record<string, unknown>;
  if (typeof s.file !== 'string' || s.file.length === 0) {
    bad(`segments[${i}].file must be a non-empty string`);
  }
  if (s.mode !== 'keep' && s.mode !== 'remove') {
    bad(`segments[${i}].mode must be "keep" or "remove"`);
  }
  if (typeof s.start !== 'number' || !Number.isFinite(s.start) || s.start < 0) {
    bad(`segments[${i}].start must be a non-negative number`);
  }
  if (typeof s.end !== 'number' || !Number.isFinite(s.end) || s.end <= (s.start as number)) {
    bad(`segments[${i}].end must be a number greater than start`);
  }
  return {
    file: s.file,
    mode: s.mode as 'keep' | 'remove',
    start: s.start as number,
    end: s.end as number,
  };
}

function parseAspect(value: unknown): AspectPreset {
  const allowed: AspectPreset[] = ['original', '16:9', '9:16', '1:1', '4:5', '4:3', '21:9'];
  if (typeof value !== 'string' || !(allowed as string[]).includes(value)) {
    bad(`aspect must be one of: ${allowed.join(', ')}`);
  }
  return value as AspectPreset;
}

function parseCrop(value: unknown): CustomCrop {
  if (!value || typeof value !== 'object') {
    bad('crop must be an object');
  }
  const c = value as Record<string, unknown>;
  if (typeof c.w !== 'number' || c.w <= 0 || !Number.isFinite(c.w)) {
    bad('crop.w must be a positive number');
  }
  if (typeof c.h !== 'number' || c.h <= 0 || !Number.isFinite(c.h)) {
    bad('crop.h must be a positive number');
  }
  const x = c.x === undefined ? 0 : Number(c.x);
  const y = c.y === undefined ? 0 : Number(c.y);
  if (!Number.isFinite(x) || x < 0) bad('crop.x must be >= 0');
  if (!Number.isFinite(y) || y < 0) bad('crop.y must be >= 0');
  return { w: c.w as number, h: c.h as number, x, y };
}

function parseMusic(value: unknown): MusicSpec {
  if (!value || typeof value !== 'object') {
    bad('music must be an object');
  }
  const m = value as Record<string, unknown>;
  if (typeof m.file !== 'string' || m.file.length === 0) {
    bad('music.file must be a non-empty string');
  }
  const volume = m.volume === undefined ? 0.6 : Number(m.volume);
  const duck = m.duck === undefined ? 0.5 : Number(m.duck);
  if (!Number.isFinite(volume) || volume < 0 || volume > 2) {
    bad('music.volume must be a number in [0, 2]');
  }
  if (!Number.isFinite(duck) || duck < 0 || duck > 1) {
    bad('music.duck must be a number in [0, 1]');
  }
  const loop = m.loop === undefined ? true : !!m.loop;
  return { file: m.file, volume, duck, loop };
}

function parseEncoder(value: unknown): EncoderSpec {
  if (!value || typeof value !== 'object') {
    bad('encoder must be an object');
  }
  const e = value as Record<string, unknown>;
  const presets = [
    'ultrafast',
    'superfast',
    'veryfast',
    'faster',
    'fast',
    'medium',
    'slow',
    'slower',
    'veryslow',
  ];
  if (e.preset !== undefined && (typeof e.preset !== 'string' || !presets.includes(e.preset))) {
    bad(`encoder.preset must be one of: ${presets.join(', ')}`);
  }
  if (e.crf !== undefined) {
    const crf = Number(e.crf);
    if (!Number.isFinite(crf) || crf < 0 || crf > 51) {
      bad('encoder.crf must be a number in [0, 51]');
    }
  }
  if (e.fps !== undefined) {
    const f = Number(e.fps);
    if (!Number.isFinite(f) || f < 0 || f > 240) {
      bad('encoder.fps must be a number in [0, 240]');
    }
  }
  if (e.audioBitrateKbps !== undefined) {
    const b = Number(e.audioBitrateKbps);
    if (!Number.isFinite(b) || b < 8 || b > 512) {
      bad('encoder.audioBitrateKbps must be a number in [8, 512]');
    }
  }
  return {
    ...(e.preset !== undefined ? { preset: e.preset as EncoderSpec['preset'] } : {}),
    ...(e.crf !== undefined ? { crf: Number(e.crf) } : {}),
    ...(e.fps !== undefined ? { fps: Number(e.fps) } : {}),
    ...(e.audioBitrateKbps !== undefined
      ? { audioBitrateKbps: Number(e.audioBitrateKbps) }
      : {}),
  };
}

function parseOptString(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') bad(`${name} must be a string`);
  if ((value as string).length > 200) bad(`${name} must be <= 200 chars`);
  return value as string;
}

function bad(message: string): never {
  const err = new Error(message) as NodeJS.ErrnoException;
  err.code = 'EBADSPEC';
  throw err;
}
