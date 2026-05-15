# EditSpec — JSON reference

The body of `POST /process` is a single JSON object matching the `EditSpec`
type in `src/types/EditSpec.ts`.

## Top-level shape

| Field      | Type                | Required | Notes                                       |
|------------|---------------------|----------|---------------------------------------------|
| `segments` | `Segment[]`         | yes      | Render order. At least one entry required.  |
| `aspect`   | `AspectPreset`      | no       | Mutually exclusive with `crop`.             |
| `crop`     | `CustomCrop`        | no       | Beats `aspect` if both are present.         |
| `music`    | `MusicSpec`         | no       | Adds a background music track.              |
| `encoder`  | `EncoderSpec`       | no       | Knobs for x264 + AAC.                       |
| `title`    | `string`            | no       | Saved into the sidecar, ≤ 200 chars.        |
| `tag`      | `string`            | no       | `"vault"` requires auth to delete.          |

## `Segment`

| Field   | Type              | Required | Notes                                                 |
|---------|-------------------|----------|-------------------------------------------------------|
| `file`  | `string`          | yes      | Filename in the upload dir (from /upload response).   |
| `mode`  | `"keep" \| "remove"` | yes   | `keep` = use [start,end]. `remove` = cut [start,end]. |
| `start` | `number` (sec)    | yes      | Non-negative.                                         |
| `end`   | `number` (sec)    | yes      | Must be > `start`.                                    |

`remove` mode probes the source duration via ffprobe and emits the two
sibling windows (`[0, start]` and `[end, duration]`). The first or last
window is omitted when it would be zero-length.

## `AspectPreset`

One of: `"original"`, `"16:9"`, `"9:16"`, `"1:1"`, `"4:5"`, `"4:3"`, `"21:9"`.

All preset crops are **center crops** of the source frame; resolution is
preserved as much as possible. All output dims are forced to even pixel
values to satisfy `yuv420p`.

## `CustomCrop`

| Field | Type      | Required | Notes                                |
|-------|-----------|----------|--------------------------------------|
| `w`   | `number`  | yes      | Output width in pixels. Floored to even. |
| `h`   | `number`  | yes      | Output height in pixels. Floored to even. |
| `x`   | `number`  | no (0)   | Left offset in pixels.               |
| `y`   | `number`  | no (0)   | Top offset in pixels.                |

Offsets are clamped to the source frame inside ffmpeg, so a misconfigured
client never crashes the encoder.

## `MusicSpec`

| Field    | Type      | Required | Default | Notes                                              |
|----------|-----------|----------|---------|----------------------------------------------------|
| `file`   | `string`  | yes      | —       | Filename in the upload dir.                        |
| `volume` | `number`  | no       | `0.6`   | Linear gain 0..2.                                  |
| `duck`   | `number`  | no       | `0.5`   | Sidechain duck depth 0..1.                         |
| `loop`   | `boolean` | no       | `true`  | Loop with `-stream_loop -1` to cover full duration.|

The source clip's audio drives a `sidechaincompress` filter against the
music — louder source = more duck. Final mix is `amix=inputs=2:duration=first`
so the output is always the same length as the concatenated source.

## `EncoderSpec`

| Field              | Type      | Default      | Notes                                  |
|--------------------|-----------|--------------|----------------------------------------|
| `preset`           | string    | `veryfast`   | Any libx264 preset.                    |
| `crf`              | number    | `20`         | 0..51. Lower = bigger + better quality.|
| `fps`              | number    | `30`         | 0 = keep source fps.                   |
| `audioBitrateKbps` | number    | `160`        | 8..512.                                |

## Full example

```json
{
  "title": "vertical reel v1",
  "segments": [
    { "file": "a.mp4", "mode": "keep",   "start": 2,  "end": 8 },
    { "file": "b.mp4", "mode": "remove", "start": 5,  "end": 9 }
  ],
  "aspect": "9:16",
  "music":  { "file": "bed.mp3", "volume": 0.5, "duck": 0.6, "loop": true },
  "encoder": { "preset": "veryfast", "crf": 22, "fps": 30, "audioBitrateKbps": 160 }
}
```

## Error responses

The /process endpoint returns `400 EBADSPEC` for any validation error with
a message field describing the offending path. Missing upload files come
back as `404 ENOENT`. ffmpeg timeouts are `504 ETIMEDOUT`.
