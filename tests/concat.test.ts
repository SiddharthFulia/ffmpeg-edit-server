import { describe, it, expect } from 'vitest';
import { buildConcatGraph } from '../src/services/ffmpeg/concat.js';

describe('buildConcatGraph', () => {
  it('emits one input triple per window', () => {
    const g = buildConcatGraph(
      [
        { file: 'a.mp4', ss: 0, t: 5 },
        { file: 'b.mp4', ss: 2, t: 3 },
      ],
      '/uploads',
    );
    expect(g.inputArgs).toEqual([
      '-ss',
      '0',
      '-t',
      '5',
      '-i',
      '/uploads/a.mp4',
      '-ss',
      '2',
      '-t',
      '3',
      '-i',
      '/uploads/b.mp4',
    ]);
  });

  it('graph has a setpts branch per input and a concat=n=2 node', () => {
    const g = buildConcatGraph(
      [
        { file: 'a.mp4', ss: 0, t: 1 },
        { file: 'b.mp4', ss: 0, t: 1 },
      ],
      '/uploads',
    );
    expect(g.filterComplex).toContain('[0:v]setpts=PTS-STARTPTS[v0]');
    expect(g.filterComplex).toContain('[1:v]setpts=PTS-STARTPTS[v1]');
    expect(g.filterComplex).toContain('[0:a]aresample=async=1');
    expect(g.filterComplex).toContain('[1:a]aresample=async=1');
    expect(g.filterComplex).toContain('[v0][a0][v1][a1]concat=n=2:v=1:a=1[vc][ac]');
    expect(g.videoMap).toBe('[vout]');
    expect(g.audioMap).toBe('[aout]');
  });

  it('defaults audio output to stereo aformat', () => {
    const g = buildConcatGraph([{ file: 'a.mp4', ss: 0, t: 1 }], '/uploads');
    expect(g.filterComplex).toContain('[ac]aformat=channel_layouts=stereo[aout]');
  });

  it('honours audioChannels=1 → mono', () => {
    const g = buildConcatGraph([{ file: 'a.mp4', ss: 0, t: 1 }], '/uploads', {
      audioChannels: 1,
    });
    expect(g.filterComplex).toContain('aformat=channel_layouts=mono');
  });

  it('threads videoFilter through after the concat node', () => {
    const g = buildConcatGraph([{ file: 'a.mp4', ss: 0, t: 1 }], '/uploads', {
      videoFilter: 'crop=200:200:0:0,fps=30,format=yuv420p',
    });
    expect(g.filterComplex).toContain('[vc]crop=200:200:0:0,fps=30,format=yuv420p[vout]');
  });

  it('falls back to a format=yuv420p safety filter when no videoFilter is given', () => {
    const g = buildConcatGraph([{ file: 'a.mp4', ss: 0, t: 1 }], '/uploads');
    expect(g.filterComplex).toContain('[vc]format=yuv420p[vout]');
  });

  it('throws on empty windows', () => {
    expect(() => buildConcatGraph([], '/uploads')).toThrow(/at least one window/);
  });

  it('does not produce a double slash when uploadDir has a trailing slash', () => {
    const g = buildConcatGraph([{ file: 'a.mp4', ss: 0, t: 1 }], '/var/uploads/');
    expect(g.inputArgs).toContain('/var/uploads/a.mp4');
  });
});
