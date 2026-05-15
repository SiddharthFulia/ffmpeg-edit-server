# ffmpeg-edit-server

> Self-hosted Node + Express + ffmpeg server-side video editor.
> Multi-clip concat, keep/cut-out trims, preset + custom-rectangle crop,
> music ducking, Range streaming, sidecar metadata, optional auth.

[![CI](https://github.com/SiddharthFulia/ffmpeg-edit-server/actions/workflows/ci.yml/badge.svg)](https://github.com/SiddharthFulia/ffmpeg-edit-server/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-18%20%7C%2020-brightgreen)](package.json)

---

## What this is

A small, dependency-light HTTP service that turns one or many uploaded video
clips + an optional music track + a JSON `EditSpec` into an MP4. It runs
ffmpeg as a single subprocess (no `fluent-ffmpeg`), builds one `-filter_complex`
graph for the whole render, and streams the output back with proper HTTP
Range support so a browser `<video>` tag can scrub it.

What it does, in one pipeline:

1. Accept multipart uploads of video + audio (multer, 500 MB cap).
2. Validate a JSON `EditSpec`.
3. Resolve `mode: "keep" | "remove"` segments into flat render windows.
4. Build a single `-filter_complex` concat graph.
5. Apply a preset OR custom-pixel-rectangle crop.
6. Normalise fps if configured.
7. Optionally mix a music track that sidechain-ducks against source audio.
8. Encode with `libx264` + `aac`, `+faststart` for fast first-frame playback.
9. Write a sidecar `.json` next to the mp4 (full spec + argv, for audit).
10. Serve back with Range, lazy poster frames, CRUD library, optional bearer auth.

---

## Quickstart

```bash
git clone https://github.com/SiddharthFulia/ffmpeg-edit-server.git
cd ffmpeg-edit-server
npm install
cp .env.example .env
npm run dev
# server on http://localhost:4010
```

You need a local `ffmpeg` and `ffprobe` on your `PATH` (or set
`FFMPEG_BIN` / `FFPROBE_BIN`).

---

## Three working curl examples

### 1. Upload two clips and a music bed

```bash
curl -X POST http://localhost:4010/upload \
  -F "files=@./a.mp4" \
  -F "files=@./b.mp4" \
  -F "files=@./bed.mp3"
```

```json
{
  "ok": true,
  "uploads": [
    { "file": "lh3xqc-aaa-a.mp4", "size": 12345678, "mimetype": "video/mp4" },
    { "file": "lh3xqc-bbb-b.mp4", "size": 7654321,  "mimetype": "video/mp4" },
    { "file": "lh3xqc-ccc-bed.mp3", "size": 200000, "mimetype": "audio/mpeg" }
  ]
}
```

### 2. Render: trim + vertical crop + ducked music

```bash
curl -X POST http://localhost:4010/process \
  -H "Content-Type: application/json" \
  -d '{
    "title": "vertical reel v1",
    "segments": [
      { "file": "lh3xqc-aaa-a.mp4", "mode": "keep",   "start": 2, "end": 8 },
      { "file": "lh3xqc-bbb-b.mp4", "mode": "remove", "start": 5, "end": 9 }
    ],
    "aspect": "9:16",
    "music":  { "file": "lh3xqc-ccc-bed.mp3", "volume": 0.5, "duck": 0.6 },
    "encoder": { "preset": "veryfast", "crf": 22, "fps": 30 }
  }'
```

```json
{
  "ok": true,
  "file": "out-lh3xq-xyz.mp4",
  "size": 9123456,
  "renderMs": 4182,
  "playbackUrl": "/library/file/out-lh3xq-xyz.mp4",
  "posterUrl":   "/library/poster/out-lh3xq-xyz.mp4"
}
```

### 3. Stream the rendered mp4 with HTTP Range

```bash
curl -i -H "Range: bytes=0-1023" \
  http://localhost:4010/library/file/out-lh3xq-xyz.mp4
# HTTP/1.1 206 Partial Content
# Content-Range: bytes 0-1023/9123456
# Content-Type: video/mp4
```

More recipes in [`examples/basic-curl.md`](examples/basic-curl.md).

---

## EditSpec schema

The full schema lives in [`docs/EDIT-SPEC.md`](docs/EDIT-SPEC.md). The
TypeScript source of truth is [`src/types/EditSpec.ts`](src/types/EditSpec.ts).

```json
{
  "title": "optional human title",
  "tag": "optional 'vault' to require auth on delete",
  "segments": [
    { "file": "<uploadedFilename>", "mode": "keep",   "start": 0, "end": 5 },
    { "file": "<uploadedFilename>", "mode": "remove", "start": 7, "end": 9 }
  ],
  "aspect": "9:16",
  "crop":   { "w": 1080, "h": 1080, "x": 420, "y": 0 },
  "music":  { "file": "<uploadedFilename>", "volume": 0.6, "duck": 0.5, "loop": true },
  "encoder": { "preset": "veryfast", "crf": 20, "fps": 30, "audioBitrateKbps": 160 }
}
```

`aspect` and `crop` are mutually exclusive; `crop` wins if both are set.
Aspect presets: `original`, `16:9`, `9:16`, `1:1`, `4:5`, `4:3`, `21:9`.

---

## ffmpeg pipeline diagram

```
   uploads/         filter_complex (single subprocess)            outputs/
 ──────────       ────────────────────────────────────────       ──────────
 a.mp4 ──┐
         │  -ss x -t y -i a.mp4   [0:v]setpts→[v0] [0:a]aresample→[a0]
 b.mp4 ──┼─►-ss x -t y -i b.mp4   [1:v]setpts→[v1] [1:a]aresample→[a1]
         │  -ss x -t y -i a.mp4   [2:v]setpts→[v2] [2:a]aresample→[a2]
         │                        concat=n=N:v=1:a=1 → [vc][ac]
         │
         │   crop=floor(.../2)*2, fps=30, format=yuv420p → [vout]
         │   aformat=channel_layouts=stereo               → [aout]
         │
 bed.mp3─┴►-stream_loop -1 -i bed.mp3
                                   [aout]asplit=2 → [src_main][src_sc]
                                   [N:a]volume=v → [music]
                                   [music][src_sc]sidechaincompress → [music_ducked]
                                   [src_main][music_ducked]amix → [aout_mixed]
                                   ─────────────────────────────────────────►  out-xxx.mp4
   x264 (preset, crf, +faststart) + AAC (160k @ 48k)              + out-xxx.json (sidecar)
```

---

## API

| Method | Path                          | Purpose                                  |
|--------|-------------------------------|------------------------------------------|
| GET    | `/health`                     | Liveness + uptime                        |
| POST   | `/upload`                     | Multipart upload (field `files`, ≤24)    |
| POST   | `/process`                    | Render an EditSpec → mp4                 |
| GET    | `/library`                    | List rendered mp4s + metadata            |
| GET    | `/library/stats`              | Count + total disk usage                 |
| GET    | `/library/info/:file`         | Sidecar JSON for one item                |
| GET    | `/library/file/:file`         | Stream the mp4 (HTTP Range supported)    |
| GET    | `/library/poster/:file`       | Lazy JPEG thumbnail                      |
| DELETE | `/library/:file`              | Delete one item + sidecar                |
| POST   | `/library/bulk-delete`        | Body `{files:[...]}` deletes many        |

---

## Env

See [`.env.example`](.env.example). Key knobs:

| Var                  | Default                | Purpose                                  |
|----------------------|------------------------|------------------------------------------|
| `PORT`               | `4010`                 | HTTP port                                |
| `UPLOAD_DIR`         | `./data/uploads`       | Where multer writes uploads              |
| `OUTPUT_DIR`         | `./data/outputs`       | Where rendered mp4 + sidecars live       |
| `POSTER_DIR`         | `./data/posters`       | Lazy JPEG cache                          |
| `MAX_UPLOAD_BYTES`   | `524288000` (500 MB)   | Per-file upload cap                      |
| `UPLOAD_TTL_SECONDS` | `86400` (24 h)         | Auto-sweep age for uploads               |
| `X264_PRESET`        | `veryfast`             | Default libx264 preset                   |
| `X264_CRF`           | `20`                   | Default CRF                              |
| `DEFAULT_FPS`        | `30`                   | 0 = keep source fps                      |
| `AUTH_TOKEN`         | *(empty)*              | If set, bearer required for vault delete |

---

## CLI

The same render pipeline is available offline:

```bash
npm run build
node dist/cli.js plan   examples/multi-clip-edit-spec.json
node dist/cli.js render examples/multi-clip-edit-spec.json --output ./out.mp4
```

`plan` prints the exact ffmpeg argv array (handy when you want to drop the
server and bake the command into a shell script).

---

## Testing

```bash
npm test
```

- Unit tests cover `expandSegments`, `cropFilter`, `concat`, `parseRange`,
  `validateSpec`.
- The integration test (`tests/integration.test.ts`) synthesises a 1-second
  testsrc + sine wave with `ffmpeg -f lavfi`, then exercises the full
  upload → process → library → range → delete path through a real HTTP
  stack via `supertest`. Skips itself if `ffmpeg` is absent.

CI runs both on Node 18 and 20 (`.github/workflows/ci.yml`).

---

## Deploy

PM2, Docker, and nginx config snippets are in [`docs/DEPLOY.md`](docs/DEPLOY.md).

---

## License

MIT © 2026 Siddharth Fulia. See [`LICENSE`](LICENSE).
