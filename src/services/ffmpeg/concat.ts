import type { Window } from '../../types/Window.js';

export interface ConcatBuildOptions {
  videoFilter?: string;
  audioChannels?: number;
}

export interface ConcatBuildResult {
  inputArgs: string[];
  filterComplex: string;
  videoMap: string;
  audioMap: string;
}

export function buildConcatGraph(
  windows: Window[],
  uploadDir: string,
  opts: ConcatBuildOptions = {},
): ConcatBuildResult {
  if (!Array.isArray(windows) || windows.length === 0) {
    throw new Error('buildConcatGraph: at least one window is required');
  }

  const inputArgs: string[] = [];
  const filterParts: string[] = [];
  const concatInputs: string[] = [];

  windows.forEach((w, i) => {
    inputArgs.push('-ss', String(w.ss), '-t', String(w.t), '-i', joinPath(uploadDir, w.file));

    // setpts + aresample per branch keeps A/V in sync across mixed-fps sources
    filterParts.push(`[${i}:v]setpts=PTS-STARTPTS[v${i}]`);
    filterParts.push(`[${i}:a]aresample=async=1:first_pts=0,asetpts=PTS-STARTPTS[a${i}]`);

    concatInputs.push(`[v${i}][a${i}]`);
  });

  filterParts.push(`${concatInputs.join('')}concat=n=${windows.length}:v=1:a=1[vc][ac]`);

  if (opts.videoFilter && opts.videoFilter.length > 0) {
    filterParts.push(`[vc]${opts.videoFilter}[vout]`);
  } else {
    filterParts.push(`[vc]format=yuv420p[vout]`);
  }

  const channels = opts.audioChannels ?? 2;
  filterParts.push(`[ac]aformat=channel_layouts=${channels === 1 ? 'mono' : 'stereo'}[aout]`);

  return {
    inputArgs,
    filterComplex: filterParts.join(';'),
    videoMap: '[vout]',
    audioMap: '[aout]',
  };
}

function joinPath(dir: string, name: string): string {
  const sep = dir.endsWith('/') || dir.endsWith('\\') ? '' : '/';
  return `${dir}${sep}${name}`;
}
