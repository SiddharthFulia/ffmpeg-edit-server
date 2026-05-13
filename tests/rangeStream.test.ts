import { describe, it, expect } from 'vitest';
import { parseRange } from '../src/services/library/rangeStream.js';

describe('parseRange', () => {
  const total = 1000;

  it('returns null for missing header', () => {
    expect(parseRange(undefined, total)).toBeNull();
  });

  it('parses bytes=0-499', () => {
    expect(parseRange('bytes=0-499', total)).toEqual({ start: 0, end: 499, total });
  });

  it('parses bytes=500- (open-ended)', () => {
    expect(parseRange('bytes=500-', total)).toEqual({ start: 500, end: 999, total });
  });

  it('parses suffix range bytes=-200', () => {
    expect(parseRange('bytes=-200', total)).toEqual({ start: 800, end: 999, total });
  });

  it('clamps end beyond EOF', () => {
    expect(parseRange('bytes=950-2000', total)).toEqual({ start: 950, end: 999, total });
  });

  it('returns null on start >= total', () => {
    expect(parseRange('bytes=1000-1500', total)).toBeNull();
  });

  it('returns null on malformed header', () => {
    expect(parseRange('chunks=0-10', total)).toBeNull();
    expect(parseRange('bytes=lol-nope', total)).toBeNull();
    expect(parseRange('bytes=-', total)).toBeNull();
  });
});
