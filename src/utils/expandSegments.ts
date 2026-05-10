import type { Segment } from '../types/EditSpec.js';
import type { Window } from '../types/Window.js';

export function expandSegments(
  segments: Segment[],
  clipDurations: Record<string, number> = {},
): Window[] {
  if (!Array.isArray(segments) || segments.length === 0) {
    throw new Error('expandSegments: segments must be a non-empty array');
  }

  const out: Window[] = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];

    if (!seg || typeof seg !== 'object') {
      throw new Error(`expandSegments: segment[${i}] is not an object`);
    }
    if (typeof seg.file !== 'string' || seg.file.length === 0) {
      throw new Error(`expandSegments: segment[${i}].file must be a non-empty string`);
    }
    if (typeof seg.start !== 'number' || typeof seg.end !== 'number') {
      throw new Error(`expandSegments: segment[${i}] start/end must be numbers`);
    }
    if (seg.start < 0) {
      throw new Error(`expandSegments: segment[${i}].start must be >= 0`);
    }
    if (seg.end <= seg.start) {
      throw new Error(`expandSegments: segment[${i}].end must be > start`);
    }

    if (seg.mode === 'keep') {
      out.push({ file: seg.file, ss: seg.start, t: seg.end - seg.start });
      continue;
    }

    if (seg.mode === 'remove') {
      const dur = clipDurations[seg.file];
      if (typeof dur !== 'number' || !Number.isFinite(dur) || dur <= 0) {
        throw new Error(
          `expandSegments: segment[${i}] mode="remove" requires clipDurations["${seg.file}"]`,
        );
      }
      if (seg.end > dur) {
        throw new Error(
          `expandSegments: segment[${i}].end (${seg.end}) exceeds clip duration ${dur}`,
        );
      }

      if (seg.start > 0) {
        out.push({ file: seg.file, ss: 0, t: seg.start });
      }
      if (dur - seg.end > 0) {
        out.push({ file: seg.file, ss: seg.end, t: dur - seg.end });
      }
      continue;
    }

    throw new Error(
      `expandSegments: segment[${i}].mode must be "keep" or "remove" (got ${String(seg.mode)})`,
    );
  }

  if (out.length === 0) {
    throw new Error('expandSegments: produced zero windows');
  }
  return out;
}
