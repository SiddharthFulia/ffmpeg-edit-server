import { describe, it, expect } from 'vitest';
import { validateSpec } from '../src/utils/validateSpec.js';

describe('validateSpec', () => {
  it('accepts a minimal keep-only spec', () => {
    const out = validateSpec({
      segments: [{ file: 'a.mp4', mode: 'keep', start: 0, end: 5 }],
    });
    expect(out.segments).toHaveLength(1);
    expect(out.segments[0].file).toBe('a.mp4');
  });

  it('rejects empty segments', () => {
    expect(() => validateSpec({ segments: [] })).toThrow(/non-empty array/);
  });

  it('accepts aspect 9:16 + custom encoder', () => {
    const out = validateSpec({
      segments: [{ file: 'a.mp4', mode: 'keep', start: 0, end: 5 }],
      aspect: '9:16',
      encoder: { preset: 'slow', crf: 18, fps: 24, audioBitrateKbps: 192 },
    });
    expect(out.aspect).toBe('9:16');
    expect(out.encoder?.preset).toBe('slow');
    expect(out.encoder?.crf).toBe(18);
  });

  it('rejects encoder.crf out of range', () => {
    expect(() =>
      validateSpec({
        segments: [{ file: 'a.mp4', mode: 'keep', start: 0, end: 1 }],
        encoder: { crf: 99 },
      }),
    ).toThrow(/crf/);
  });

  it('rejects music.duck > 1', () => {
    expect(() =>
      validateSpec({
        segments: [{ file: 'a.mp4', mode: 'keep', start: 0, end: 1 }],
        music: { file: 'm.mp3', duck: 5 },
      }),
    ).toThrow(/duck/);
  });

  it('rejects unknown preset', () => {
    expect(() =>
      validateSpec({
        segments: [{ file: 'a.mp4', mode: 'keep', start: 0, end: 1 }],
        encoder: { preset: 'turbo' },
      }),
    ).toThrow(/preset/);
  });

  it('rejects crop with negative width', () => {
    expect(() =>
      validateSpec({
        segments: [{ file: 'a.mp4', mode: 'keep', start: 0, end: 1 }],
        crop: { w: -1, h: 100 },
      }),
    ).toThrow(/crop.w/);
  });

  it('throws on non-object input', () => {
    expect(() => validateSpec(null)).toThrow();
    expect(() => validateSpec('string')).toThrow();
    expect(() => validateSpec(42)).toThrow();
  });
});
