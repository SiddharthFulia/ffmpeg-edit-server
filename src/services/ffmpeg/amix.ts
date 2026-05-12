import type { MusicSpec } from '../../types/EditSpec.js';

export interface AmixResult {
  inputArgs: string[];
  filterFragment: string;
  audioMap: string;
}

export function buildAmix(
  music: MusicSpec,
  musicInputIndex: number,
  srcAudioLabel: string,
  musicPath: string,
): AmixResult {
  const volume = music.volume ?? 0.6;
  const duck = music.duck ?? 0.5;
  const loop = music.loop !== false;

  const inputArgs: string[] = [];
  if (loop) {
    inputArgs.push('-stream_loop', '-1');
  }
  inputArgs.push('-i', musicPath);

  const srcRaw = srcAudioLabel;
  const musicIn = `[${musicInputIndex}:a]`;
  const srcName = srcRaw.replace(/[[\]]/g, '');

  // higher duck → lower threshold → more aggressive sidechain attenuation
  const sidechainThreshold = Math.max(0.001, 1 - duck);
  const fragment = [
    `[${srcName}]asplit=2[src_main][src_sc]`,
    `${musicIn}volume=${volume}[music]`,
    `[music][src_sc]sidechaincompress=threshold=${sidechainThreshold}:ratio=8:attack=20:release=400[music_ducked]`,
    `[src_main][music_ducked]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout_mixed]`,
  ].join(';');

  return {
    inputArgs,
    filterFragment: fragment,
    audioMap: '[aout_mixed]',
  };
}
