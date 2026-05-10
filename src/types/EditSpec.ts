export type AspectPreset =
  | 'original'
  | '16:9'
  | '9:16'
  | '1:1'
  | '4:5'
  | '4:3'
  | '21:9';

export interface CustomCrop {
  w: number;
  h: number;
  x?: number;
  y?: number;
}

export interface Segment {
  file: string;
  /** "keep" = keep [start,end]; "remove" = cut [start,end] out of the clip. */
  mode: 'keep' | 'remove';
  start: number;
  end: number;
}

export interface MusicSpec {
  file: string;
  volume?: number;
  duck?: number;
  loop?: boolean;
}

export interface EncoderSpec {
  preset?:
    | 'ultrafast'
    | 'superfast'
    | 'veryfast'
    | 'faster'
    | 'fast'
    | 'medium'
    | 'slow'
    | 'slower'
    | 'veryslow';
  crf?: number;
  /** 0 or undefined = keep source fps */
  fps?: number;
  audioBitrateKbps?: number;
}

export interface EditSpec {
  segments: Segment[];
  /** crop wins if both aspect and crop are provided */
  aspect?: AspectPreset;
  crop?: CustomCrop;
  music?: MusicSpec;
  encoder?: EncoderSpec;
  title?: string;
  /** items tagged "vault" require auth to delete */
  tag?: string;
}
