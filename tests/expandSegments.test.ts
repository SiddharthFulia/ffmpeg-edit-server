import { describe, it, expect } from 'vitest';
import { expandSegments } from '../src/utils/expandSegments.js';

describe('expandSegments', () => {
  it('emits a single window for a single keep segment', () => {
    const w = expandSegments([
      { file: 'a.mp4', mode: 'keep', start: 2, end: 7 },
    ]);
    expect(w).toEqual([{ file: 'a.mp4', ss: 2, t: 5 }]);
  });

  it('concatenates multiple keep windows preserving order', () => {
    const w = expandSegments([
      { file: 'a.mp4', mode: 'keep', start: 0, end: 3 },
      { file: 'b.mp4', mode: 'keep', start: 1, end: 4 },
      { file: 'a.mp4', mode: 'keep', start: 5, end: 6 },
    ]);
    expect(w).toEqual([
      { file: 'a.mp4', ss: 0, t: 3 },
      { file: 'b.mp4', ss: 1, t: 3 },
      { file: 'a.mp4', ss: 5, t: 1 },
    ]);
  });

  it('remove mode splits the clip around the cut interval', () => {
    const w = expandSegments(
      [{ file: 'a.mp4', mode: 'remove', start: 2, end: 5 }],
      { 'a.mp4': 10 },
    );
    expect(w).toEqual([
      { file: 'a.mp4', ss: 0, t: 2 },
      { file: 'a.mp4', ss: 5, t: 5 },
    ]);
  });

  it('remove mode at start emits only the tail', () => {
    const w = expandSegments(
      [{ file: 'a.mp4', mode: 'remove', start: 0, end: 3 }],
      { 'a.mp4': 10 },
    );
    expect(w).toEqual([{ file: 'a.mp4', ss: 3, t: 7 }]);
  });

  it('remove mode at end emits only the head', () => {
    const w = expandSegments(
      [{ file: 'a.mp4', mode: 'remove', start: 5, end: 10 }],
      { 'a.mp4': 10 },
    );
    expect(w).toEqual([{ file: 'a.mp4', ss: 0, t: 5 }]);
  });

  it('throws when remove mode is missing the clip duration', () => {
    expect(() =>
      expandSegments([{ file: 'a.mp4', mode: 'remove', start: 1, end: 2 }]),
    ).toThrow(/clipDurations/);
  });

  it('throws when remove end exceeds clip duration', () => {
    expect(() =>
      expandSegments(
        [{ file: 'a.mp4', mode: 'remove', start: 5, end: 20 }],
        { 'a.mp4': 10 },
      ),
    ).toThrow(/exceeds clip duration/);
  });

  it('throws on empty array', () => {
    expect(() => expandSegments([])).toThrow(/non-empty array/);
  });

  it('throws when start >= end', () => {
    expect(() =>
      expandSegments([{ file: 'a.mp4', mode: 'keep', start: 5, end: 5 }]),
    ).toThrow(/end must be > start/);
  });

  it('throws on negative start', () => {
    expect(() =>
      expandSegments([{ file: 'a.mp4', mode: 'keep', start: -1, end: 5 }]),
    ).toThrow(/start must be >= 0/);
  });

  it('throws on unknown mode', () => {
    expect(() =>
      // @ts-expect-error testing invalid input
      expandSegments([{ file: 'a.mp4', mode: 'lol', start: 0, end: 1 }]),
    ).toThrow(/mode must be/);
  });

  it('handles a mixed keep + remove sequence across two clips', () => {
    const w = expandSegments(
      [
        { file: 'a.mp4', mode: 'keep', start: 0, end: 4 },
        { file: 'b.mp4', mode: 'remove', start: 3, end: 6 },
        { file: 'a.mp4', mode: 'keep', start: 8, end: 9 },
      ],
      { 'b.mp4': 10 },
    );
    expect(w).toEqual([
      { file: 'a.mp4', ss: 0, t: 4 },
      { file: 'b.mp4', ss: 0, t: 3 },
      { file: 'b.mp4', ss: 6, t: 4 },
      { file: 'a.mp4', ss: 8, t: 1 },
    ]);
  });
});
