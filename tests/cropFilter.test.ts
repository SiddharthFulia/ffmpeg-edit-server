import { describe, it, expect } from 'vitest';
import { cropExprForAspect, cropExprForCustom } from '../src/services/ffmpeg/cropFilter.js';

describe('cropExprForAspect', () => {
  it('returns null for "original"', () => {
    expect(cropExprForAspect('original')).toBeNull();
  });

  it('produces an even-dim 16:9 expression', () => {
    const e = cropExprForAspect('16:9');
    expect(e).toBe(
      'crop=floor(min(iw\\,ih*16/9)/2)*2:floor(min(ih\\,iw*9/16)/2)*2:(iw-floor(min(iw\\,ih*16/9)/2)*2)/2:(ih-floor(min(ih\\,iw*9/16)/2)*2)/2',
    );
  });

  it('produces 9:16 (vertical) crop', () => {
    const e = cropExprForAspect('9:16');
    expect(e).toContain('crop=');
    expect(e).toContain('min(iw\\,ih*9/16)');
    expect(e).toContain('min(ih\\,iw*16/9)');
  });

  it('produces 1:1 square crop with floor/2*2 dims', () => {
    const e = cropExprForAspect('1:1');
    expect(e).toContain('floor(min(iw\\,ih*1/1)/2)*2');
    expect(e).toContain('floor(min(ih\\,iw*1/1)/2)*2');
  });

  it('produces 4:5 portrait crop', () => {
    const e = cropExprForAspect('4:5');
    expect(e).toContain('min(iw\\,ih*4/5)');
  });

  it('produces 21:9 cinematic crop', () => {
    const e = cropExprForAspect('21:9');
    expect(e).toContain('min(iw\\,ih*21/9)');
  });

  it('escapes commas inside min() so -filter_complex parses correctly', () => {
    const e = cropExprForAspect('1:1');
    // raw commas inside expressions would be parsed as filter separators
    expect(e).not.toMatch(/min\([^)]*[^\\],/);
  });
});

describe('cropExprForCustom', () => {
  it('builds an even-dim expression with floored origin', () => {
    const e = cropExprForCustom({ w: 1280, h: 720, x: 100, y: 50 });
    expect(e).toBe(
      'crop=floor(1280/2)*2:floor(720/2)*2:min(max(100\\,0)\\,iw-floor(1280/2)*2):min(max(50\\,0)\\,ih-floor(720/2)*2)',
    );
  });

  it('defaults x/y to 0 when omitted', () => {
    const e = cropExprForCustom({ w: 640, h: 480 });
    expect(e).toContain('min(max(0\\,0)');
  });

  it('floors odd dimensions down by clamping via floor(.../2)*2', () => {
    const e = cropExprForCustom({ w: 1281, h: 721 });
    expect(e).toContain('floor(1281/2)*2');
    expect(e).toContain('floor(721/2)*2');
  });

  it('clamps negative offsets to >= 0 via max(.,0)', () => {
    const e = cropExprForCustom({ w: 100, h: 100, x: -20, y: -10 });
    expect(e).toContain('min(max(0\\,0)\\,iw-floor(100/2)*2)');
  });

  it('throws on non-positive dimensions', () => {
    expect(() => cropExprForCustom({ w: 0, h: 100 })).toThrow();
    expect(() => cropExprForCustom({ w: 100, h: -1 })).toThrow();
  });
});
